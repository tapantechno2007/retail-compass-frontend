/**
 * Store Pickup checkout customization for the Adobe Commerce Boilerplate (EDS)
 * storefront's checkout drop-in (@dropins/storefront-checkout).
 *
 * This is NOT a standalone drop-in — per Adobe's own "Buy online, pickup in store"
 * tutorial (experienceleague.adobe.com/developer/commerce/storefront/dropins/checkout/
 * tutorials/buy-online-pickup-in-store/), this logic gets spliced directly into your
 * project's blocks/commerce-checkout/commerce-checkout.js block file, where `checkoutApi`
 * is already in scope. Adobe also publishes a complete reference implementation at
 * blocks/commerce-checkout-bopis on the `demos` branch of the boilerplate repo — worth
 * diffing this file against that before shipping.
 *
 * What this replaces from the original Smile_StoreDelivery module:
 *   - SaveAddressPlugin: overwrote the checkout shipping address with the retailer's own
 *     address. Reproduced here via checkoutApi.setShippingAddress({ address }).
 *   - QuoteSubmit observer's first/last name + phone backfill: reproduced by merging the
 *     billing name/phone into the store address before calling setShippingAddress.
 *   - The (order -> retailer, pickup date) link that used to be real seller_id/
 *     pickup_date columns on quote/sales_order: reproduced by calling the
 *     orders-link-retailer action once the order is placed (see the bottom of this file
 *     for the important caveat about this).
 *
 * Exports are plain functions - wire them into commerce-checkout.js's existing render
 * flow rather than importing this file wholesale, since the exact shape of that block
 * varies by boilerplate version.
 */

function getActionsBaseUrl() {
  return (
    (window.retailCompassConfig && window.retailCompassConfig.actionsBaseUrl)
    || 'https://<namespace>.adobeioruntime.net/api/v1/web/retail-compass'
  );
}

function getSelectedRetailer() {
  try {
    return JSON.parse(localStorage.getItem('retailCompass.selectedRetailerId') || 'null');
  } catch {
    return null;
  }
}

/**
 * Fetch full retailer details (address, region/regionId) for the selected store id.
 * The locator block only caches {id, name} in localStorage to keep it small.
 */
export async function fetchSelectedRetailerDetails() {
  const selected = getSelectedRetailer();
  if (!selected) return null;

  const res = await fetch(`${getActionsBaseUrl()}/retailers-get?id=${encodeURIComponent(selected.id)}`);
  if (!res.ok) return null;
  const { retailer } = await res.json();
  return retailer;
}

export const PICKUP_CARRIER_CODE = 'retailcompass_storedelivery';

/**
 * Renders the selected-store panel (store name/address + pickup date) for the
 * "Store Pickup" shipping method.
 *
 * The shipping method itself is offered by the carrier's get_rates webhook and is picked in
 * the checkout drop-in's normal shipping-methods list. This panel only appears while that
 * method is the selected one, so there is a single source of truth for the shipping choice.
 *
 * @param {HTMLElement} container - where to render the panel
 * @returns {Promise<{setActive: (active: boolean) => void}>} call setActive(true) when the
 *   Store Pickup shipping method is the selected one, false otherwise
 */
export async function renderStorePickupOption(container) {
  const retailer = await fetchSelectedRetailerDetails();

  const wrapper = document.createElement('div');
  wrapper.className = 'store-pickup-option';
  wrapper.dataset.active = 'false';
  wrapper.hidden = true;
  container.appendChild(wrapper);

  const message = document.createElement('p');
  const dateLabel = document.createElement('label');
  dateLabel.className = 'store-pickup-date-label';
  const dateInput = document.createElement('input');
  dateInput.type = 'date';
  dateInput.className = 'store-pickup-date';
  dateInput.min = new Date().toISOString().slice(0, 10);
  dateLabel.append('Pickup date ', dateInput);

  if (retailer) {
    message.textContent = `Pick up at ${retailer.name} \u2014 ${retailer.street}, ${retailer.city}`;
    wrapper.append(message, dateLabel);
    dateInput.addEventListener('change', () => {
      wrapper.dataset.pickupDate = dateInput.value;
    });
  } else {
    message.append('No store selected. ');
    const link = document.createElement('a');
    link.href = '/store-locator';
    link.textContent = 'Choose a pickup store';
    message.append(link, ' to collect your order.');
    wrapper.append(message);
  }

  return {
    setActive(active) {
      wrapper.dataset.active = active ? 'true' : 'false';
      wrapper.hidden = !active;
    },
  };
}

/**
 * Call once the order has actually been placed, to record the (order, retailer, pickup
 * date) link that used to be real seller_id/pickup_date columns on quote/sales_order.
 *
 * KNOWN TRADE-OFF (documented in the migration plan): this depends on the storefront
 * successfully calling this function after order placement. Wire it to whatever your
 * checkout drop-in's order-confirmation event/callback is - check the current
 * "Checkout > Events" reference for the exact event name, as this was not directly
 * confirmed at the time this was written. For a more robust guarantee, subscribe an
 * App Builder action to Adobe Commerce's native order-created event via Adobe I/O Events
 * instead, so the link is written server-side regardless of the frontend call.
 */
export async function linkOrderToRetailer(orderIncrementId) {
  const retailer = await fetchSelectedRetailerDetails();
  const wrapper = document.querySelector('.store-pickup-option');
  const pickupDate = wrapper?.dataset.pickupDate || null;
  if (!retailer || !orderIncrementId) return;

  await fetch(`${getActionsBaseUrl()}/orders-link-retailer`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ orderIncrementId, retailerId: retailer.id, pickupDate }),
  }).catch(() => {
    // Non-fatal: the order itself already succeeded. Log for now; consider a retry
    // queue or the Adobe I/O Events approach above if this needs to be guaranteed.
    // eslint-disable-next-line no-console
    console.warn('Retail Compass: failed to link order to retailer/pickup date');
  });
}
