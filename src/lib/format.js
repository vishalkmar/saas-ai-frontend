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

/**
 * File sizes, in the units the operating system that produced the file uses.
 *
 * Binary units (1024), because that is what Windows Explorer, macOS Finder and
 * every file manager show. Being technically right with 1000 means a customer's
 * "12.4 MB" file reads as 13 MB here, and they conclude the number is wrong.
 */
export function formatBytes(bytes) {
  // `Number(null)` is 0, so a missing size would otherwise render as "0 B" —
  // which reads as "this file is empty" rather than "we do not know yet".
  if (bytes === null || bytes === undefined || bytes === '') return '—';

  const value = Number(bytes);
  if (!Number.isFinite(value) || value < 0) return '—';
  if (value === 0) return '0 B';

  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const exponent = Math.min(units.length - 1, Math.floor(Math.log(value) / Math.log(1024)));
  const scaled = value / 1024 ** exponent;

  // Whole bytes never need a decimal; a 1.5MB file reads worse as "2MB".
  return `${exponent === 0 ? scaled : scaled.toFixed(scaled >= 10 ? 0 : 1)} ${units[exponent]}`;
}

/** `1234` → `20m 34s`, for job durations. */
export function formatDuration(ms) {
  // Same trap as `formatBytes`: a job that has not run yet must not report
  // "0ms", which reads as "it finished instantly".
  if (ms === null || ms === undefined || ms === '') return '—';

  const value = Number(ms);
  if (!Number.isFinite(value) || value < 0) return '—';
  if (value < 1000) return `${Math.round(value)}ms`;

  const seconds = Math.round(value / 1000);
  if (seconds < 60) return `${seconds}s`;

  const minutes = Math.floor(seconds / 60);
  return `${minutes}m ${seconds % 60}s`;
}
