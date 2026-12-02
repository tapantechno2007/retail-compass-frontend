/**
 * Header store indicator for the Adobe Commerce Boilerplate (EDS) storefront.
 *
 * Shows the shopper's selected store in the header ("Pickup: <store name>") and a
 * "Choose a store" link to the Store Locator page when none is selected.
 * Stays in sync with the store-locator block via the 'retail-compass:store-selected'
 * and 'retail-compass:store-cleared' events, and across tabs via the 'storage' event.
 *
 * Usage (in blocks/header/header.js, after the nav is built):
 *   import { initStoreIndicator } from '../../scripts/store-indicator.js';
 *   initStoreIndicator(nav.querySelector('.nav-tools') || nav);
 */

const STORAGE_KEY = 'retailCompass.selectedRetailerId';
const LOCATOR_PATH = '/store-locator';

function getSelectedRetailer() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
  } catch {
    return null;
  }
}

function injectStyles() {
  if (document.getElementById('store-indicator-styles')) return;
  const style = document.createElement('style');
  style.id = 'store-indicator-styles';
  style.textContent = `
    .store-indicator { display: inline-flex; align-items: center; gap: 6px; font-size: 14px; white-space: nowrap; }
    .store-indicator a { color: inherit; text-decoration: none; display: inline-flex; align-items: center; gap: 6px; }
    .store-indicator a:hover { text-decoration: underline; }
    .store-indicator-pin::before { content: '\\1F4CD'; }
    .store-indicator-label { font-weight: 600; max-width: 180px; overflow: hidden; text-overflow: ellipsis; }
    .store-indicator-change { font-size: 12px; opacity: 0.8; }
    @media (max-width: 899px) { .store-indicator-label { max-width: 110px; } }
  `;
  document.head.appendChild(style);
}

function render(el) {
  const selected = getSelectedRetailer();
  el.textContent = '';

  const link = document.createElement('a');
  link.href = LOCATOR_PATH;

  const pin = document.createElement('span');
  pin.className = 'store-indicator-pin';
  pin.setAttribute('aria-hidden', 'true');
  link.appendChild(pin);

  if (selected && selected.name) {
    link.setAttribute('aria-label', `Your store: ${selected.name}. Change store`);
    const label = document.createElement('span');
    label.className = 'store-indicator-label';
    label.textContent = selected.name;
    const change = document.createElement('span');
    change.className = 'store-indicator-change';
    change.textContent = 'Change';
    link.append(label, change);
  } else {
    link.setAttribute('aria-label', 'Choose a store');
    const label = document.createElement('span');
    label.className = 'store-indicator-label';
    label.textContent = 'Choose a store';
    link.appendChild(label);
  }

  el.appendChild(link);
}

export function initStoreIndicator(container) {
  if (!container || container.querySelector('.store-indicator')) return;
  injectStyles();

  const el = document.createElement('div');
  el.className = 'store-indicator';
  container.prepend(el);
  render(el);

  const refresh = () => render(el);
  document.addEventListener('retail-compass:store-selected', refresh);
  document.addEventListener('retail-compass:store-cleared', refresh);
  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY || e.key === null) refresh();
  });
}

export default initStoreIndicator;
