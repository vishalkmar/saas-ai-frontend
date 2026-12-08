import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * The shell asks the workspace what the plan includes, for the nav locks and
 * for search. One mock stands in for the whole tenant API so these tests are
 * about the shell — not about the network.
 */
const workspace = vi.hoisted(() => ({ current: { plan: { planName: 'Starter', features: {} } } }));

vi.mock('@/lib/api/tenant.js', () => ({
  useWorkspace: () => ({ data: workspace.current, isPending: workspace.current === null }),
  useWorkspaceSearch: () => ({ data: { results: [] }, isFetching: false }),
}));

// The shell is rendered without a signed-in admin; a Super Admin sees every item,
// unless a test narrows `granted` (Phase 40.4 page guards).
const granted = vi.hoisted(() => ({ only: null }));
vi.mock('@/lib/permissions.js', async (importOriginal) => ({
  ...(await importOriginal()),
  useCan: () => (permission) => granted.only === null || granted.only.includes(permission),
}));

const { ConsoleLayout } = await import('@/layouts/ConsoleLayout.jsx');
const { adminNav, tenantNav } = await import('@/config/navigation.js');

/** Matches a nav item by its label from the start — a locked item's name has
 *  "Upgrade" appended, and the brand link's name ends with the realm. */
const navName = (label) => new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);

function renderShell({ nav = tenantNav, homeTo = '/app', at = '/app' } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[at]}>
        <Routes>
          <Route
            path={`${homeTo}/*`}
            element={
              <ConsoleLayout
                nav={nav}
                brand="Agent Platform"
                realm={homeTo === '/app' ? 'Dashboard' : 'Admin Console'}
                homeTo={homeTo}
                showUserMenu={false}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  workspace.current = { plan: { planName: 'Starter', features: {} } };
  granted.only = null;
});

describe('ConsoleLayout: navigation', () => {
  it('renders every section and every item from the config', () => {
    renderShell();
    const sidebar = screen.getByLabelText('Dashboard navigation');

    for (const group of tenantNav) {
      expect(within(sidebar).getByText(group.section)).toBeInTheDocument();
      for (const item of group.items) {
        expect(within(sidebar).getByRole('link', { name: navName(item.label) })).toHaveAttribute(
          'href',
          item.to,
        );
      }
    }
  });

  it('marks the current section as the active link', () => {
    renderShell({ at: '/app/team' });
    const sidebar = screen.getByLabelText('Dashboard navigation');

    expect(within(sidebar).getByRole('link', { name: navName('Team') })).toHaveClass('bg-brand-50');
    // `end` on the root entry keeps Dashboard from staying lit on every screen.
    expect(within(sidebar).getByRole('link', { name: 'Dashboard' })).not.toHaveClass('bg-brand-50');
  });

  it('opens and closes the mobile drawer', async () => {
    const user = userEvent.setup();
    renderShell();

    // Only the desktop sidebar to begin with.
    expect(screen.getAllByLabelText('Dashboard navigation')).toHaveLength(1);

    const header = screen.getByRole('banner');

    await user.click(within(header).getByRole('button', { name: 'Open navigation' }));
    expect(screen.getAllByLabelText('Dashboard navigation')).toHaveLength(2);

    await user.click(within(header).getByRole('button', { name: 'Close navigation' }));
    expect(screen.getAllByLabelText('Dashboard navigation')).toHaveLength(1);
  });
});

describe('ConsoleLayout: plan gating', () => {
  it('locks a gated item the plan does not include, rather than hiding it', () => {
    renderShell();
    const apiKeys = screen.getByRole('link', { name: navName('API Keys & SDK') });

    // Still reachable — a customer who never sees the feature never discovers
    // the reason to upgrade.
    expect(apiKeys).toHaveAttribute('href', '/app/api-keys');
    expect(within(apiKeys).getByText('Upgrade')).toBeInTheDocument();
  });

  it('drops the lock once the plan includes the feature', () => {
    workspace.current = { plan: { planName: 'Growth', features: { api_access: true } } };
    renderShell();

    expect(
      within(screen.getByRole('link', { name: navName('API Keys & SDK') })).queryByText('Upgrade'),
    ).toBeNull();
  });

  it('shows no lock at all while the plan is still loading', () => {
    // Flashing "Upgrade" at somebody who already pays is worse than a blank.
    workspace.current = null;
    renderShell();

    expect(screen.queryByText('Upgrade')).toBeNull();
  });

  it('never locks an ungated item', () => {
    renderShell();
    expect(within(screen.getByRole('link', { name: navName('Invoices') })).queryByText('Upgrade')).toBeNull();
  });
});

describe('ConsoleLayout: breadcrumb and search', () => {
  it('hides the breadcrumb on the console root', () => {
    renderShell({ at: '/app' });
    expect(screen.queryByLabelText('Breadcrumb')).toBeNull();
  });

  it('shows the trail on a section screen', () => {
    renderShell({ at: '/app/settings' });
    const crumbs = within(screen.getByLabelText('Breadcrumb')).getAllByRole('listitem');

    expect(crumbs.map((li) => li.textContent)).toEqual(['Dashboard', 'Account', 'Settings']);
    expect(
      within(screen.getByLabelText('Breadcrumb')).getByRole('link', { name: 'Dashboard' }),
    ).toHaveAttribute('href', '/app');
  });

  it('offers workspace search in the tenant dashboard', () => {
    renderShell();
    expect(screen.getByRole('button', { name: /Search/ })).toBeInTheDocument();
  });

  it('does not offer it in the admin console, whose search is a different feature', () => {
    // An admin searching across tenants is scoped differently; it is not this.
    renderShell({ nav: adminNav, homeTo: '/admin', at: '/admin' });
    expect(screen.queryByRole('button', { name: /Search/ })).toBeNull();
  });
});

describe('ConsoleLayout: on a phone (Phase 34)', () => {
  it('opens the drawer with focus inside it, and closes it on Escape', async () => {
    const user = userEvent.setup();
    renderShell();

    await user.click(screen.getByRole('button', { name: 'Open navigation' }));
    const drawers = screen.getAllByRole('navigation', { name: 'Dashboard navigation' });
    const drawer = drawers.at(-1);
    expect(drawer).toContainElement(document.activeElement);
    expect(within(drawer).getByRole('radiogroup', { name: 'Colour theme' })).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.getAllByRole('navigation', { name: 'Dashboard navigation' })).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Open navigation' })).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('ConsoleLayout: permissions (Phase 40.1)', () => {
  it('shows an admin only the screens their permissions open, and drops empty sections', async () => {
    const { visibleNav } = await import('@/lib/permissions.js');
    const granted = new Set(['dashboard:read', 'leads:read', 'tickets:read']);
    const visible = visibleNav(adminNav, (permission) => granted.has(permission));
    expect(visible.flatMap((group) => group.items.map((item) => item.label))).toEqual([
      'Overview',
      'Leads & Onboarding',
      'Support Tickets',
      'Design System',
    ]);
    expect(visible.map((group) => group.section)).not.toContain('Money');
  });

  it('filters the customer dashboard by workspace permissions (Phase 40.5)', async () => {
    const { visibleNav } = await import('@/lib/permissions.js');
    const editor = ['workspace:read', 'answers:read', 'reports:read'];
    const labels = visibleNav(tenantNav, (key) => editor.includes(key)).flatMap((group) =>
      group.items.map((item) => item.label),
    );
    expect(labels).toContain('Training Studio');
    expect(labels).toContain('Notifications');
    expect(labels).not.toContain('Invoices');
    expect(labels).not.toContain('API Keys & SDK');
  });
});

describe('ConsoleLayout: page guards (Phase 40.4)', () => {
  it('finds the permission a page needs from the nav item it sits under', async () => {
    const { pagePermission } = await import('@/lib/permissions.js');
    expect(pagePermission(adminNav, '/admin', '/admin')).toBe('dashboard:read');
    expect(pagePermission(adminNav, '/admin/roles/new', '/admin')).toBe('roles:read');
    expect(pagePermission(adminNav, '/admin/staff/123/', '/admin')).toBe('staff:read');
    // Outside the nav, and not held behind the dashboard.
    expect(pagePermission(adminNav, '/admin/account', '/admin')).toBeNull();
    expect(pagePermission(tenantNav, '/app/agents', '/app')).toBe('agents:read');
    expect(pagePermission(tenantNav, '/app/notifications', '/app')).toBeNull();
  });

  it('says so instead of opening a page the person may not use', () => {
    granted.only = ['dashboard:read'];
    renderShell({ nav: adminNav, homeTo: '/admin', at: '/admin/plans' });
    expect(screen.getByText('You do not have access to this page')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to the start page' })).toHaveAttribute('href', '/admin');
  });

  it('starts a role without the home page at the first page it may open (Phase 40.6)', () => {
    granted.only = ['inbox:read', 'inbox:reply'];
    renderShell({ nav: tenantNav, homeTo: '/app', at: '/app' });
    expect(screen.queryByText('You do not have access to this page')).toBeNull();
    expect(screen.getByRole('link', { name: 'Inbox' })).toHaveAttribute('aria-current', 'page');
  });

  it('points a refused workspace member at their own start page, and at an Owner', () => {
    granted.only = ['inbox:read'];
    renderShell({ nav: tenantNav, homeTo: '/app', at: '/app/invoices' });
    expect(screen.getByText(/Ask an Owner of this workspace/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to the start page' })).toHaveAttribute('href', '/app/inbox');
  });

  it('opens it when they may', () => {
    granted.only = ['dashboard:read', 'plans:read'];
    renderShell({ nav: adminNav, homeTo: '/admin', at: '/admin/plans' });
    expect(screen.queryByText('You do not have access to this page')).toBeNull();
  });
});
