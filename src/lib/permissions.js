import { useCallback } from 'react';

import { useAuth } from './auth-context.jsx';

/**
 * What the signed-in person may do: staff (Phase 40.1) or a workspace member
 * (Phase 40.5), each against their own catalogue.
 *
 * The server sends the permission list with every sign-in and refresh. The
 * screens use it to hide what would only answer 403 — it is a courtesy, not
 * the control: every route checks the same permission on the server.
 *
 * `can('leads:create')`, `can('team:manage')`. With no list, nothing is granted.
 */
export function useCan() {
  const { user } = useAuth();
  const permissions = user?.permissions;
  return useCallback(
    (permission) => Array.isArray(permissions) && permissions.includes(permission),
    [permissions],
  );
}

/** Navigation groups with the items this person may open; empty groups dropped. */
export function visibleNav(nav, can) {
  return nav
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => !item.permission || can(item.permission)),
    }))
    .filter((group) => group.items.length > 0);
}

/**
 * The permission a page needs (Phase 40.4): the nav item it sits under, by the
 * longest matching path. `/admin/roles/new` needs what `/admin/roles` needs.
 * The home item only covers itself, so pages outside the nav (your own
 * notifications) are not held behind the dashboard. `null`: no requirement.
 *
 * @param {Array<{ items: Array<{ to: string, permission?: string }> }>} nav
 * @param {string} pathname
 * @param {string} homeTo
 */
export function pagePermission(nav, pathname, homeTo) {
  const path = pathname.replace(/\/$/, '') || '/';
  let best = null;
  for (const item of nav.flatMap((group) => group.items)) {
    const covers = path === item.to || (item.to !== homeTo && path.startsWith(`${item.to}/`));
    if (covers && (!best || item.to.length > best.to.length)) best = item;
  }
  return best?.permission ?? null;
}
