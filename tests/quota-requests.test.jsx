import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import { FeedbackProvider } from '@/components/ui/feedback.jsx';
import { a11yViolations } from './a11y.js';

/** Phase 48.16 — asking for more, and staff deciding. */
vi.mock('@/lib/permissions.js', async (original) => ({ ...(await original()), useCan: () => () => true }));

const sent = vi.hoisted(() => []);
vi.mock('@/lib/api-client.js', () => ({
  api: {
    get: vi.fn(async (path) => {
      if (path === '/tenant/usage/entitlements') {
        return { data: { plan: { name: 'Growth' }, limits: [{ key: 'bots', label: 'Bots', unit: 'count', kind: 'level', value: 5, unlimited: false, used: 5 }, { key: 'storage_bytes', label: 'Storage', unit: 'bytes', kind: 'level', value: 1024 ** 3, unlimited: false, used: 0 }] } };
      }
      if (path === '/tenant/usage/requests') {
        return { data: [{ id: 'r1', key: 'bots', limitLabel: 'Bots', unit: 'count', currentValue: 5, requestedValue: 20, status: 'REJECTED', decisionNote: 'Upgrade instead.', createdAt: '2026-12-20T00:00:00Z', grantedValue: null }] };
      }
      if (path === '/admin/quota-requests') {
        return { data: [{ id: 'q1', key: 'bots', limitLabel: 'Bots', unit: 'count', currentValue: 5, requestedValue: 20, reason: 'Seasonal bots', status: 'PENDING', createdAt: '2026-12-20T00:00:00Z', tenant: { id: 't1', name: 'Shah Traders' }, plan: { name: 'Growth' }, usage: { used: 5, value: 5, percentUsed: 100 } }] };
      }
      return { data: [] };
    }),
    post: vi.fn(async (path, body) => {
      sent.push({ path, body });
      return { data: {} };
    }),
  },
}));

const { RequestsPage } = await import('@/pages/tenant/usage/RequestsPage.jsx');
const { QuotaRequestsPage } = await import('@/pages/admin/QuotaRequestsPage.jsx');

function renderIt(element, path = '/') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <FeedbackProvider>
        <MemoryRouter initialEntries={[path]}>{element}</MemoryRouter>
      </FeedbackProvider>
    </QueryClientProvider>,
  );
}

describe('limit requests', () => {
  it('lets a workspace ask for more storage in GB, and shows what support said', async () => {
    const user = userEvent.setup();
    const { container } = renderIt(<RequestsPage />, '/app/usage/requests?key=storage_bytes');
    expect(await screen.findByText('Support: Upgrade instead.')).toBeInTheDocument();
    expect(screen.getByText(/You have 1.0 GB on your plan/)).toBeInTheDocument();
    await user.type(screen.getByLabelText('How much you need (GB)'), '5');
    await user.type(screen.getByLabelText('What it is for'), 'Product catalogue images');
    await user.click(screen.getByRole('button', { name: 'Send request' }));
    expect(sent.at(-1)).toEqual({ path: '/tenant/usage/requests', body: { key: 'storage_bytes', requestedValue: 5 * 1024 ** 3, reason: 'Product catalogue images' } });
    expect(await a11yViolations(container)).toEqual([]);
  });

  it('lets staff approve with the value they grant', async () => {
    const user = userEvent.setup();
    renderIt(<QuotaRequestsPage />);
    const table = await screen.findByRole('table', { name: 'Limit requests' });
    expect(within(table).getByText('5 (100%)')).toBeInTheDocument();
    await user.click(within(table).getByRole('button', { name: 'Approve' }));
    const dialog = screen.getByRole('dialog');
    await user.clear(within(dialog).getByLabelText('Grant'));
    await user.type(within(dialog).getByLabelText('Grant'), '15');
    await user.click(within(dialog).getByRole('button', { name: 'Approve' }));
    expect(sent.at(-1)).toEqual({ path: '/admin/quota-requests/q1/approve', body: { value: 15 } });
  });
});
