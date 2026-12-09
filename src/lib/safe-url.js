/**
 * Links whose address came from data (security phase).
 *
 * React 18 renders `href="javascript:…"` as given — it only warns. Any address
 * that came from a customer, a lead form, a bot flow or a chat message goes
 * through here first, so a `javascript:`, `data:` or `vbscript:` link becomes
 * no link at all instead of script running in somebody's signed-in session.
 *
 * Browsers ignore tabs and newlines anywhere in a URL and leading control
 * characters, so `java\tscript:` *is* `javascript:` to them; those are removed
 * before the scheme is judged, and the cleaned value is what is returned.
 *
 * @param {unknown} value
 * @param {{ allow?: string[] }} [options]  schemes allowed, with the colon
 * @returns {string|undefined} a safe URL, or undefined
 */
export function safeHref(value, { allow = ['https:', 'http:', 'mailto:', 'tel:'] } = {}) {
  if (typeof value !== 'string') return undefined;
  // eslint-disable-next-line no-control-regex -- removing exactly these is the point
  const cleaned = value.replace(/[\u0000- \u007F]+/g, (run, offset) => (offset === 0 ? '' : run)).replace(/[\t\n\r]/g, '').trim();
  if (!cleaned) return undefined;

  // A protocol-relative `//evil.example` or `/\evil.example` leaves the site.
  if (/^[/\\]{2}/.test(cleaned) || cleaned.startsWith('/\\')) return undefined;

  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(cleaned)?.[1];
  // No scheme: a path, a `#hash` or `?query` on this site — cannot run script.
  if (!scheme) return cleaned;

  if (!allow.includes(`${scheme.toLowerCase()}:`)) return undefined;
  try {
    const url = new URL(cleaned);
    if (url.username || url.password) return undefined;
    return url.href;
  } catch {
    return undefined;
  }
}
