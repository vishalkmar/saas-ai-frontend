import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import { FeedbackProvider } from '@/components/ui/feedback.jsx';
import { a11yViolations } from './a11y.js';

/** Phase 48.17 — the staff view of usage across workspaces. */
vi.mock('@/lib/permissions.js', async (original) => ({ ...(await original()), useCan: () => () => true }));

const sent = vi.hoisted(() => []);
const busy = { id: 't1', name: 'Shah Traders', slug: 'shah', status: 'ACTIVE', signupSource: 'self_serve', plan: { name: 'Growth' }, revenueMinor: 3_999_900, costMinor: 4_100_000, marginMinor: -100_100, messages: 9000, apiCalls: 40, callMinutes: 0, storageBytes: 5 * 1024 ** 2, anomaly: { messagesToday: 900, dailyAverage: 10 } };
const calm = { ...busy, id: 't2', name: 'Quiet Co', marginMinor: 0, revenueMinor: 0, costMinor: 0, anomaly: null, plan: { name: 'Free' }, signupSource: 'contract' };
vi.mock('@/lib/api-client.js', () => ({
  api: {
    get: vi.fn(async (path) => {
      if (path === '/admin/platform-usage') {
        return {
          data: {
            totals: { workspaces: 2, paying: 1, mrrMinor: 3_999_900, costMinor: 4_100_000, storageBytes: 10 * 1024 ** 2, messages: 18000, apiCalls: 80, anomalies: 1 },
            plans: [{ id: 'p1', name: 'Growth', subscribers: 1, mrrMinor: 3_999_900, isActive: true }],
            top: { messages: [{ id: 't1', name: 'Shah Traders', value: 9000 }], storageBytes: [], apiCalls: [], costMinor: [] },
            workspaces: [busy, calm],
          },
        };
      }
      if (path === '/admin/platform-usage/tenants/t1') {
        return { data: { overview: {}, storage: {}, limits: { plan: { name: 'Growth' }, limits: [{ key: 'bots', label: 'Bots', unit: 'count', kind: 'level', value: 5, unlimited: false, used: 2, percentUsed: 40, override: null }] } } };
      }
      if (path === '/admin/platform-usage/orphans') {
        return { data: { count: 1, bytes: 1234, items: [{ id: 'o1', provider: 'local', key: 'tenants/x/lost.pdf', bytes: 1234, tenantName: 'Quiet Co', firstSeen: '2026-12-20T00:00:00Z' }] } };
      }
      return { data: [] };
    }),
    put: vi.fn(async (path, body) => {
      sent.push({ path, body });
      return { data: {} };
    }),
    delete: vi.fn(async (path) => {
      sent.push({ path });
      return { data: { removed: true } };
    }),
  },
}));

const { PlatformUsagePage } = await import('@/pages/admin/PlatformUsagePage.jsx');

function renderIt() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <FeedbackProvider>
        <MemoryRouter>
          <PlatformUsagePage />
        </MemoryRouter>
      </FeedbackProvider>
    </QueryClientProvider>,
  );
}

describe('platform usage', () => {
  it('shows totals, plans and the growth warning, with no a11y faults', async () => {
    const { container } = renderIt();
    expect(await screen.findByText('Monthly revenue')).toBeInTheDocument();
    expect(screen.getByText(/1 workspace sent over 3×/)).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Plans' })).toBeInTheDocument();
    expect(await a11yViolations(container)).toEqual([]);
  });

  it('lists workspaces with a loss in words, filters to sudden growth, and sets an override', async () => {
    const user = userEvent.setup();
    renderIt();
    await screen.findByText('Monthly revenue');
    await user.click(screen.getByRole('tab', { name: 'Workspaces' }));
    const table = screen.getByRole('table', { name: 'Workspaces' });
    expect(within(table).getByText(/\(loss\)/)).toBeInTheDocument();
    await user.click(screen.getByLabelText('Only sudden growth'));
    expect(within(screen.getByRole('table', { name: 'Workspaces' })).queryByText('Quiet Co')).not.toBeInTheDocument();

    await user.click(within(screen.getByRole('table', { name: 'Workspaces' })).getByRole('button', { name: /Shah Traders/ }));
    const dialog = await screen.findByRole('dialog');
    await user.click(await within(dialog).findByRole('button', { name: 'Set override' }));
    await user.clear(within(dialog).getByLabelText('Limit'));
    await user.type(within(dialog).getByLabelText('Limit'), '12');
    await user.type(within(dialog).getByLabelText(/Reason/), 'Pilot extension');
    await user.click(within(dialog).getByRole('button', { name: 'Save override' }));
    expect(sent.at(-1)).toEqual({ path: '/admin/quota-requests/tenants/t1/limits/bots', body: { value: 12, reason: 'Pilot extension' } });
  });

  it('deletes an unaccounted file only after confirming', async () => {
    const user = userEvent.setup();
    renderIt();
    await user.click(await screen.findByRole('tab', { name: 'Unaccounted files' }));
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    await user.click(await screen.findByRole('button', { name: 'Delete file' }));
    expect(sent.at(-1)).toEqual({ path: '/admin/platform-usage/orphans/o1' });
  });
});
