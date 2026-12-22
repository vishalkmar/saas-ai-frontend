/**
 * Where am I — derived from the navigation config, not maintained separately.
 *
 * A breadcrumb list kept by hand is one that goes stale the first time a screen
 * moves, and a stale breadcrumb is worse than none: it points somewhere the
 * reader is not. This reads the same `adminNav` / `tenantNav` the sidebar reads,
 * so the two can never disagree.
 */

const HEADER_PAGES = { account: 'Account & security', 'my-notifications': 'Notifications' };

/**
 * Resolve a pathname to a trail of crumbs.
 *
 * @param {Array<{section: string, items: Array<{to: string, label: string, end?: boolean}>}>} nav
 * @param {string} pathname
 * @param {string} [homeTo] the console root, whose own nav item is the home crumb
 * @returns {Array<{label: string, to: string|null}>} last crumb is the current page (`to: null`)
 */
export function resolveCrumbs(nav, pathname, homeTo) {
  const path = normalise(pathname);
  const items = nav.flatMap((group) => group.items.map((item) => ({ ...item, section: group.section })));

  /*
   * Longest prefix wins.
   *
   * `/admin/leads/lead_1` matches both `/admin` and `/admin/leads`; the deeper
   * one is the one the reader is actually inside. Matching on `startsWith`
   * alone would also match `/admin/leadsomething`, hence the segment boundary.
   */
  let best = null;
  for (const item of items) {
    const to = normalise(item.to);
    if (path !== to && !path.startsWith(`${to}/`)) continue;
    if (!best || to.length > normalise(best.to).length) best = item;
  }

  const home = items.find((item) => normalise(item.to) === normalise(homeTo ?? ''));

  if (!best) return home ? [{ label: home.label, to: null }] : [];

  const crumbs = [];

  // The console root, unless it is the page we are on.
  if (home && normalise(home.to) !== normalise(best.to)) {
    crumbs.push({ label: home.label, to: home.to });
  }

  // The section is context, not a destination — there is no page behind it.
  if (best.section && (!home || normalise(best.to) !== normalise(home.to))) {
    crumbs.push({ label: best.section, to: null });
  }

  // Pages opened from the header, under no sidebar entry.
  const own = HEADER_PAGES[path.split('/').pop()];
  if (own && home && best === home) return [{ label: home.label, to: home.to }, { label: own, to: null }];

  const isDetail = path !== normalise(best.to);
  crumbs.push({ label: best.label, to: isDetail ? best.to : null });

  /*
   * A detail route (`/admin/leads/lead_1`) gets a final crumb, but not the id:
   * "lead_1" tells the reader nothing they did not already know, and the record
   * has a name that the page itself is better placed to show.
   */
  if (isDetail) crumbs.push({ label: 'Details', to: null });

  return crumbs;
}

function normalise(value) {
  const path = String(value ?? '').trim();
  return path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path;
}
