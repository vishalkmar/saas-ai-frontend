/*
 * Applies the reader's theme before the first paint (Phase 34).
 *
 * A separate file, not an inline script, because the Content-Security-Policy
 * (public/_headers) allows scripts from 'self' only. Loaded synchronously in
 * <head> on purpose: deferring it is what causes the white flash it exists to
 * prevent. The rule must match resolveTheme() in src/lib/theme.js.
 */
(function () {
  var choice = 'system';
  try {
    var stored = window.localStorage.getItem('theme');
    if (stored === 'light' || stored === 'dark' || stored === 'system') choice = stored;
  } catch (e) {
    // Storage refused (private window): follow the system.
  }
  var dark =
    choice === 'dark' ||
    (choice === 'system' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
})();
