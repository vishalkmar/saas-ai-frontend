import { useEffect, useState } from 'react';

/**
 * Light, dark, or follow the system (Phase 34, module 34.02).
 *
 * The choice is the reader's and is kept in localStorage under `theme`. What
 * is applied is `data-theme="light" | "dark"` on <html>, which every token in
 * src/styles/index.css keys off. `system` resolves through the OS setting and
 * follows it live, so a laptop that switches at sunset switches the app too.
 *
 * public/theme-init.js applies the same rule before the first paint — without
 * it a dark-mode reader would see a white flash on every load. The two must
 * agree; tests/theme.test.js checks that they do.
 */

export const THEMES = ['light', 'dark', 'system'];
const KEY = 'theme';
const EVENT = 'theme-change';

const media = () =>
  typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : null;

export function storedTheme() {
  try {
    const value = window.localStorage.getItem(KEY);
    return THEMES.includes(value) ? value : 'system';
  } catch {
    return 'system';
  }
}

/** What a choice means right now: always `light` or `dark`. */
export function resolveTheme(choice) {
  if (choice === 'light' || choice === 'dark') return choice;
  return media()?.matches ? 'dark' : 'light';
}

export function applyTheme(choice = storedTheme()) {
  document.documentElement.dataset.theme = resolveTheme(choice);
}

export function setTheme(choice) {
  if (!THEMES.includes(choice)) return;
  try {
    window.localStorage.setItem(KEY, choice);
  } catch {
    // A private window can refuse storage. The theme still applies for now.
  }
  applyTheme(choice);
  window.dispatchEvent(new CustomEvent(EVENT, { detail: choice }));
}

/** The reader's choice, kept in step across every toggle on the page. */
export function useTheme() {
  const [choice, setChoice] = useState(storedTheme);

  useEffect(() => {
    const onChange = (event) => setChoice(event.detail);
    window.addEventListener(EVENT, onChange);

    // Following the system means following it while the page is open, too.
    const query = media();
    const onSystem = () => {
      if (storedTheme() === 'system') applyTheme('system');
    };
    query?.addEventListener?.('change', onSystem);

    return () => {
      window.removeEventListener(EVENT, onChange);
      query?.removeEventListener?.('change', onSystem);
    };
  }, []);

  return [choice, setTheme];
}
