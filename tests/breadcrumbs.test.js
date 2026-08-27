import { describe, expect, it } from 'vitest';

import { adminNav, tenantNav } from '@/config/navigation.js';
import { resolveCrumbs } from '@/lib/breadcrumbs.js';

const labels = (crumbs) => crumbs.map((c) => c.label);

describe('resolveCrumbs', () => {
  it('shows only the page itself at the console root', () => {
    expect(resolveCrumbs(tenantNav, '/app', '/app')).toEqual([{ label: 'Dashboard', to: null }]);
  });

  it('puts the section between home and the page', () => {
    const crumbs = resolveCrumbs(tenantNav, '/app/team', '/app');

    expect(labels(crumbs)).toEqual(['Dashboard', 'Account', 'Team & Roles']);
    expect(crumbs[0].to).toBe('/app');
    // The section is context, not a destination — nothing lives behind it.
    expect(crumbs[1].to).toBeNull();
    // The current page never links to itself.
    expect(crumbs.at(-1).to).toBeNull();
  });

  it('takes the deepest matching item, not the first', () => {
    // `/admin/leads/lead_1` matches `/admin` too; the deeper one is where we are.
    expect(labels(resolveCrumbs(adminNav, '/admin/leads/lead_1', '/admin'))).toEqual([
      'Overview',
      'Business',
      'Leads & Onboarding',
      'Details',
    ]);
  });

  it('links back to the list from a detail page', () => {
    const crumbs = resolveCrumbs(adminNav, '/admin/customers/cus_9', '/admin');
    expect(crumbs.find((c) => c.label === 'Customer Directory').to).toBe('/admin/customers');
  });

  it('does not match a sibling that merely shares a prefix', () => {
    // `/app/teamwork` is not inside `/app/team`.
    expect(labels(resolveCrumbs(tenantNav, '/app/teamwork', '/app'))).toEqual(['Dashboard', 'Details']);
  });

  it('tolerates a trailing slash', () => {
    expect(labels(resolveCrumbs(tenantNav, '/app/settings/', '/app'))).toEqual([
      'Dashboard',
      'Account',
      'Settings',
    ]);
  });

  it('degrades to the console root for a path outside the nav', () => {
    // One crumb, which <Breadcrumb> renders as nothing at all — better than
    // guessing a label for a route the nav has never heard of.
    expect(resolveCrumbs(tenantNav, '/docs/sdks', '/app')).toEqual([{ label: 'Dashboard', to: null }]);
  });

  it('returns an empty trail when there is no home item either', () => {
    expect(resolveCrumbs(tenantNav, '/docs/sdks', '/nowhere')).toEqual([]);
  });
});
