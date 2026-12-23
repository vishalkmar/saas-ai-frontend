import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';

/**
 * The Usage & Billing hub (Phase 48.9): one sidebar entry, with its own
 * navigation — a column on wide screens, a select on narrow ones — like a
 * cloud billing console. Pages join `USAGE_PAGES` as they are built.
 */
export const USAGE_PAGES = [
  { to: '/app/usage', label: 'Overview', end: true },
  { to: '/app/usage/plan', label: 'My plan' },
  { to: '/app/usage/storage', label: 'Storage' },
  { to: '/app/usage/explorer', label: 'Usage explorer' },
  { to: '/app/usage/agents', label: 'Agents' },
  { to: '/app/usage/api', label: 'API usage' },
  { to: '/app/usage/monitoring', label: 'Monitoring' },
  { to: '/app/usage/activity', label: 'Activity' },
  { to: '/app/usage/plans', label: 'Plans' },
  { to: '/app/usage/invoices', label: 'Invoices' },
  { to: '/app/usage/requests', label: 'Limit requests' },
  { to: '/app/usage/help', label: 'How it works' },
];

export function UsageHubLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const current =
    [...USAGE_PAGES].sort((a, b) => b.to.length - a.to.length).find((page) =>
      page.end ? location.pathname === page.to : location.pathname.startsWith(page.to),
    ) ?? USAGE_PAGES[0];

  return (
    <div className="grid gap-6 lg:grid-cols-[12rem_minmax(0,1fr)]">
      <nav aria-label="Usage and billing" className="lg:sticky lg:top-6 lg:self-start">
        <label className="lg:hidden">
          <span className="sr-only">Usage and billing page</span>
          <select
            className="h-10 w-full rounded-lg border border-line-strong bg-surface-raised px-3 text-sm text-ink"
            value={current.to}
            onChange={(event) => navigate(event.target.value)}
          >
            {USAGE_PAGES.map((page) => (
              <option key={page.to} value={page.to}>
                {page.label}
              </option>
            ))}
          </select>
        </label>
        <ul className="hidden space-y-0.5 lg:block">
          {USAGE_PAGES.map((page) => (
            <li key={page.to}>
              <NavLink
                to={page.to}
                end={page.end}
                className={({ isActive }) =>
                  `block rounded-lg px-3 py-2 text-sm ${isActive ? 'bg-surface-sunken font-medium text-ink' : 'text-ink-muted hover:text-ink'}`
                }
              >
                {page.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <div className="min-w-0">
        <Outlet />
      </div>
    </div>
  );
}
