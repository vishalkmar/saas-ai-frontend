import { describe, expect, it } from 'vitest';

import { leadingZeroBits, solveBotChallenge } from '../src/lib/bot-proof.js';
import { safeHref } from '../src/lib/safe-url.js';

/** Security phase: links from data, and the bot-guard puzzle solver. */

describe('safeHref', () => {
  it('drops script-running schemes however they are spelled', () => {
    for (const evil of [
      'javascript:alert(1)',
      'JAVASCRIPT:alert(1)',
      ' javascript:alert(1)',
      'java\tscript:alert(1)',
      'java\nscript:alert(1)',
      '\u0001javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'vbscript:msgbox(1)',
      '//evil.example/x',
      '/\\evil.example',
      'https://user:pass@evil.example/',
    ]) {
      expect(safeHref(evil), JSON.stringify(evil)).toBeUndefined();
    }
  });

  it('keeps ordinary links', () => {
    expect(safeHref('https://acme.com')).toBe('https://acme.com/');
    expect(safeHref('mailto:hi@acme.com')).toBe('mailto:hi@acme.com');
    expect(safeHref('/app/inbox')).toBe('/app/inbox');
    expect(safeHref('#pricing')).toBe('#pricing');
    expect(safeHref('tel:+911234567890', { allow: ['https:'] })).toBeUndefined();
  });
});

describe('the bot-guard solver', () => {
  it('finds an answer with the asked-for zero bits', async () => {
    const proof = await solveBotChallenge('abc.def', 8);
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(proof)));
    expect(leadingZeroBits(digest)).toBeGreaterThanOrEqual(8);
    expect(proof.startsWith('abc.def:')).toBe(true);
  });
});
