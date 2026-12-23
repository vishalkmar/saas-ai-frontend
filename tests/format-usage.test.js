import { describe, expect, it } from 'vitest';

import { formatCount, formatLimit } from '@/lib/format-usage.js';

/** Phase 48.7/48.9 — one way to write limits everywhere. */
describe('formatLimit', () => {
  it('says unlimited, not included, sizes and counts the way a person reads them', () => {
    expect(formatLimit({ unlimited: true, value: 0 })).toBe('Unlimited');
    expect(formatLimit({ unlimited: false, value: 0 })).toBe('Not included');
    expect(formatLimit({ unlimited: false, value: 10 * 1024 ** 3 }, { unit: 'bytes' })).toBe('10 GB');
    expect(formatLimit({ unlimited: false, value: 100000 }, { unit: 'messages' })).toBe('1,00,000');
  });

  it('adds what going over costs, unless asked not to', () => {
    const billed = { unlimited: false, value: 25000, mode: 'OVERAGE', overagePriceMinor: 39900, overageUnit: 1000 };
    expect(formatLimit(billed)).toBe('25,000, then ₹399 per 1,000');
    expect(formatLimit(billed, {}, { withOverage: false })).toBe('25,000');
    expect(formatLimit({ ...billed, overageUnit: 1, overagePriceMinor: 900 })).toBe('25,000, then ₹9 each');
  });

  it('writes counts in Indian grouping and nothing as a dash', () => {
    expect(formatCount(1234567)).toBe('12,34,567');
    expect(formatCount(null)).toBe('—');
  });
});
