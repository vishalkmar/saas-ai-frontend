/**
 * Display formatting shared across screens.
 *
 * Money in particular lives here rather than in whichever component needed it
 * first: the backend stores integer minor units, so every screen that shows a
 * price has to divide by 100 — and a screen that forgets is off by a factor of
 * a hundred in a customer-facing number.
 */

/**
 * @param {number} minor amount in minor units (paise)
 * @param {string} [currency] ISO 4217 code
 * @param {{ precise?: boolean }} [options] `precise` keeps the paise
 */
export function money(minor, currency = 'INR', { precise = false } = {}) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    minimumFractionDigits: precise ? 2 : 0,
    maximumFractionDigits: precise ? 2 : 0,
  }).format((minor ?? 0) / 100);
}

/** Short date, or an em dash when there is nothing to show. */
export function formatDate(value) {
  return value ? new Date(value).toLocaleDateString() : '—';
}

export function formatDateTime(value) {
  return value ? new Date(value).toLocaleString() : '—';
}

/** `SUPER_ADMIN` → `Super Admin`. */
export function formatEnum(value) {
  return String(value ?? '')
    .toLowerCase()
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}
