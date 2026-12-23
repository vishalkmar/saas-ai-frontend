import { formatBytes, money } from './format.js';

/**
 * One way to write usage and limits everywhere (Phase 48.7; the usage pages in
 * 48.9+ use the same). Counts in Indian grouping, bytes in binary units,
 * money in rupees.
 */

/** @param {number|null|undefined} value */
export function formatCount(value) {
  if (value === null || value === undefined) return '—';
  return Number(value).toLocaleString('en-IN');
}

/**
 * A limit as a person reads it: "Unlimited", "10 GB", "25,000", "Not included",
 * and what going over costs when it is billed.
 *
 * @param {{ value: number, unlimited: boolean, mode?: string, overagePriceMinor?: number, overageUnit?: number }} limit
 * @param {{ unit?: string }} [definition]
 * @param {{ withOverage?: boolean, currency?: string }} [options]
 */
export function formatLimit(limit, definition = {}, { withOverage = true, currency = 'INR' } = {}) {
  if (!limit) return '—';
  if (limit.unlimited) return 'Unlimited';
  if (!limit.value) return 'Not included';
  const amount = definition.unit === 'bytes' ? formatBytes(limit.value) : formatCount(limit.value);
  if (withOverage && limit.mode === 'OVERAGE' && limit.overagePriceMinor > 0) {
    const per = (limit.overageUnit ?? 1) > 1 ? ` per ${formatCount(limit.overageUnit)}` : ' each';
    return `${amount}, then ${money(limit.overagePriceMinor, currency)}${per}`;
  }
  return amount;
}
