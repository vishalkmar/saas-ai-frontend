import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import { a11yViolations } from './a11y.js';

/**
 * Phase 36, module 36.03 — the Customer Directory on the shared table: it
 * sorts, and it sorts by what a customer is worth a month, so a yearly deal
 * is not ranked twelve times too high.
 */

vi.mock('@/lib/api/tenants.js', async (original) => ({
  ...(await original()),
  useTenants: () => ({
    isPending: false,
    isError: false,
    refetch: () => {},
    data: {
      data: [
        {
          id: 't-1',
          name: 'Acme Retail',
          slug: 'acme',
          status: 'ACTIVE',
          subscription: { planName: 'Growth', amountMinor: 1_200_000, billingCycle: 'YEARLY' },
          owner: { email: 'meera@acme.test' },
          createdAt: '2026-01-10T00:00:00Z',
          activatedAt: '2026-01-12T00:00:00Z',
        },
        {
          id: 't-2',
          name: 'Beta Co',
          slug: 'beta',
          status: 'PENDING',
          subscription: { planName: 'Starter', amountMinor: 200_000, billingCycle: 'MONTHLY' },
          owner: null,
          createdAt: '2026-11-01T00:00:00Z',
          activatedAt: null,
        },
      ],
      pagination: { total: 2 },
    },
  }),
}));

const { CustomerDirectory } = await import('@/pages/admin/CustomerDirectory.jsx');

describe('the Customer Directory', () => {
  it('says what it is, flags waiting workspaces, and sorts by monthly value', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <MemoryRouter>
        <CustomerDirectory />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Customer Directory' })).toBeInTheDocument();
    expect(screen.getByText('1 waiting to be activated')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Value/ }));
    const names = screen
      .getAllByRole('row')
      .slice(1)
      .map((row) => within(row).getByRole('link').textContent);
    // ₹12,000 a year is ₹1,000 a month, less than ₹2,000 a month.
    expect(names).toEqual(['Acme Retail', 'Beta Co']);

    expect(await a11yViolations(container)).toEqual([]);
  });
});
