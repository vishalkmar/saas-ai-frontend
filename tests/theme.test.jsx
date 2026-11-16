import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ThemeToggle } from '@/components/ui/ThemeToggle.jsx';
import { applyTheme, resolveTheme, setTheme, storedTheme } from '@/lib/theme.js';

/**
 * Phase 34, module 34.02 — the theme toggle.
 *
 * Two pieces decide the theme: public/theme-init.js before the first paint,
 * and src/lib/theme.js after. If they disagree the page flips colour while it
 * loads, so every combination of stored choice and OS setting is checked
 * against both.
 */

const initScript = readFileSync(
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public/theme-init.js'),
  'utf8',
);

let osDark = false;
const listeners = new Set();

beforeEach(() => {
  window.localStorage.clear();
  delete document.documentElement.dataset.theme;
  osDark = false;
  window.matchMedia = (query) => ({
    media: query,
    get matches() {
      return query.includes('dark') && osDark;
    },
    addEventListener: (_type, fn) => listeners.add(fn),
    removeEventListener: (_type, fn) => listeners.delete(fn),
  });
});

afterEach(() => listeners.clear());

const runInitScript = () => {
  // eslint-disable-next-line no-new-func -- running the shipped file exactly as the browser does
  new Function(initScript)();
  return document.documentElement.dataset.theme;
};

describe('choosing a theme', () => {
  it('follows the system until the reader chooses', () => {
    expect(storedTheme()).toBe('system');
    osDark = true;
    expect(resolveTheme('system')).toBe('dark');
    osDark = false;
    expect(resolveTheme('system')).toBe('light');
  });

  it('applies and remembers an explicit choice', () => {
    setTheme('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(window.localStorage.getItem('theme')).toBe('dark');

    setTheme('light');
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('ignores a value that is not a theme', () => {
    window.localStorage.setItem('theme', 'purple');
    expect(storedTheme()).toBe('system');
  });
});

describe('the pre-paint script agrees with the app', () => {
  it.each([
    ['light', false],
    ['light', true],
    ['dark', false],
    ['dark', true],
    ['system', false],
    ['system', true],
    [null, false],
    [null, true],
    ['nonsense', true],
  ])('stored %s, OS dark %s', (stored, dark) => {
    if (stored) window.localStorage.setItem('theme', stored);
    osDark = dark;

    const beforePaint = runInitScript();
    applyTheme();
    expect(beforePaint).toBe(document.documentElement.dataset.theme);
  });
});

describe('the toggle', () => {
  it('offers all three, marks the current one, and switches the page', async () => {
    const user = userEvent.setup();
    render(<ThemeToggle />);

    const group = screen.getByRole('radiogroup', { name: 'Colour theme' });
    expect(group).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'System' })).toHaveAttribute('aria-checked', 'true');

    await user.click(screen.getByRole('radio', { name: 'Dark' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(screen.getByRole('radio', { name: 'Dark' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radio', { name: 'System' })).toHaveAttribute('aria-checked', 'false');
  });

  it('keeps two toggles on one page in step', async () => {
    const user = userEvent.setup();
    render(
      <>
        <ThemeToggle />
        <ThemeToggle />
      </>,
    );

    await user.click(screen.getAllByRole('radio', { name: 'Light' })[0]);
    for (const radio of screen.getAllByRole('radio', { name: 'Light' })) {
      expect(radio).toHaveAttribute('aria-checked', 'true');
    }
  });

  it('follows the OS live while set to system', () => {
    render(<ThemeToggle />);
    applyTheme('system');
    expect(document.documentElement.dataset.theme).toBe('light');

    osDark = true;
    for (const listener of listeners) listener();
    expect(document.documentElement.dataset.theme).toBe('dark');
  });
});
