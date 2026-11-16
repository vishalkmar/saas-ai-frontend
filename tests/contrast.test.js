import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/**
 * Phase 34 (module 34.03) — every colour pair the screens use meets WCAG AA in
 * both themes, measured from the tokens in src/styles/index.css.
 *
 * 4.5:1 for text (badges are small text, so their pairs are 4.5 too); 3:1 for
 * icons and progress marks; 1.5:1 for the strong border, which separates
 * rather than carries meaning. A token change that breaks one fails here,
 * before anybody has to squint at a screen.
 */

const css = readFileSync(
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/styles/index.css'),
  'utf8',
);

function tokens(selector) {
  const start = css.indexOf(selector);
  if (start === -1) throw new Error(`${selector} not found in index.css`);
  const open = css.indexOf('{', start);
  const close = css.indexOf('}', open);
  const out = {};
  for (const match of css.slice(open, close).matchAll(/--color-([\w-]+):\s*oklch\(([^)]+)\)/g)) {
    out[match[1]] = match[2].trim().split(/\s+/).map(Number);
  }
  return out;
}

function linearSrgb([L, C, h]) {
  const a = C * Math.cos((h * Math.PI) / 180);
  const b = C * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((v) => Math.min(1, Math.max(0, v)));
}

const luminance = (color) => {
  const [r, g, b] = linearSrgb(color);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

export function contrast(x, y) {
  const [hi, lo] = [luminance(x), luminance(y)].sort((p, q) => q - p);
  return (hi + 0.05) / (lo + 0.05);
}

const WHITE = [1, 0, 0];
const light = tokens('@theme');
const dark = { ...light, ...tokens(":root[data-theme='dark']") };

/** [foreground, background, minimum]. `white` is literal white text. */
const PAIRS = [
  ['ink', 'surface', 4.5],
  ['ink', 'surface-raised', 4.5],
  ['ink-muted', 'surface-raised', 4.5],
  ['ink-muted', 'surface-sunken', 4.5],
  ['ink-subtle', 'surface-raised', 3],
  ['ink-inverse', 'surface-inverse', 4.5],
  ['link', 'surface', 4.5],
  ['link', 'surface-raised', 4.5],
  ['link', 'surface-sunken', 4.5],
  ['link', 'brand-50', 4.5], // brand badge
  ['brand-900', 'brand-50', 4.5], // chat bubbles
  ['danger', 'surface-raised', 4.5],
  ['danger', 'danger-soft', 4.5], // danger badge, error text in alerts
  ['success', 'success-soft', 4.5], // success badge
  ['info', 'info-soft', 4.5], // info badge
  ['ink', 'warning-soft', 4.5], // warning badge and callouts
  ['success', 'surface-raised', 3],
  ['warning', 'surface-raised', 3], // warning icons and bars
  ['line-strong', 'surface-raised', 1.5],
  ['white', 'brand-600', 4.5], // primary buttons
  ['white', 'danger-strong', 4.5], // danger buttons, the unread badge
];

describe.each([
  ['light', light],
  ['dark', dark],
])('the %s theme', (_, theme) => {
  it.each(PAIRS)('%s on %s is at least %s:1', (fg, bg, minimum) => {
    const foreground = fg === 'white' ? WHITE : theme[fg];
    expect(foreground, `--color-${fg}`).toBeDefined();
    expect(theme[bg], `--color-${bg}`).toBeDefined();
    expect(contrast(foreground, theme[bg])).toBeGreaterThanOrEqual(minimum);
  });
});

describe('the theme wiring', () => {
  it('defines a dark value for every token the light theme has', () => {
    const lightOnly = Object.keys(tokens('@theme')).filter(
      (name) => !(name in tokens(":root[data-theme='dark']")),
    );
    // The brand scale steps nobody uses as text or fill in dark mode would be
    // listed here; every one of them is defined, so the list is empty.
    expect(lightOnly).toEqual([]);
  });

  it('ties `dark:` to the toggle, not to the operating system', () => {
    expect(css).toMatch(/@custom-variant dark \(&:where\(\[data-theme='dark'\]/);
  });
});
