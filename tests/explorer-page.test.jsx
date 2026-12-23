import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { FeedbackProvider } from '@/components/ui/feedback.jsx';
import { a11yViolations } from './a11y.js';

/** Phase 48.11 — the usage explorer. */

const calls = vi.hoisted(() => ({ get: [], download: [] }));
const RESULT = {
  meters: [
    { key: 'MESSAGES', label: 'Messages', unit: 'messages' },
    { key: 'API_CALLS', label: 'API calls', unit: 'calls' },
  ],
  metric: { key: 'MESSAGES', label: 'Messages', unit: 'messages' },
  groupBy: 'agent',
  granularity: 'day',
  total: 300,
  previousTotal: 200,
  groups: [
    { key: 'a1', label: 'Sales agent', quantity: 200, share: 2 / 3, previous: 150 },
    { key: 'a2', label: 'Support agent', quantity: 100, share: 1 / 3, previous: 50 },
  ],
  points: [
    { bucket: '2026-12-19T00:00', values: { a1: 120, a2: 30 } },
    { bucket: '2026-12-20T00:00', values: { a1: 80, a2: 70 } },
  ],
};

const CHARGES = { limitKey: 'messages_per_period', label: 'Messages', used: 1600, value: 1000, unlimited: false, mode: 'OVERAGE', overagePriceMinor: 5000, overageUnit: 100, overageMinor: 30000, currency: 'INR', periodEnd: '2026-12-01T00:00:00Z' };

vi.mock('@/lib/api-client.js', () => ({
  api: {
    get: vi.fn(async (path, options) => {
      calls.get.push({ path, query: options?.query });
      return { data: options?.query?.from?.startsWith('2026-11-01') ? { ...RESULT, charges: CHARGES } : RESULT };
    }),
  },
}));
vi.mock('@/lib/api/billing.js', () => ({
  downloadFile: vi.fn(async (...args) => {
    calls.download.push(args);
  }),
}));

const { ExplorerPage } = await import('@/pages/tenant/usage/ExplorerPage.jsx');

function Where() {
  return <p data-testid="where">{useLocation().search}</p>;
}

function renderAt(path) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <FeedbackProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/app/usage/explorer" element={<><ExplorerPage /><Where /></>} />
          </Routes>
        </MemoryRouter>
      </FeedbackProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  calls.get = [];
  calls.download = [];
  window.localStorage.clear();
});

describe('the usage explorer', () => {
  it('reads its view from the address and keeps it there', async () => {
    const user = userEvent.setup();
    renderAt('/app/usage/explorer?metric=MESSAGES&groupBy=agent&range=7');
    expect(await screen.findByText('300')).toBeInTheDocument();
    expect(calls.get.at(-1)).toMatchObject({ path: '/tenant/usage/explore', query: { metric: 'MESSAGES', groupBy: 'agent' } });
    expect(screen.getByText('+50% now')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Metric'), 'API_CALLS');
    expect(screen.getByTestId('where').textContent).toContain('metric=API_CALLS');
    expect(calls.get.at(-1).query.metric).toBe('API_CALLS');

    const table = screen.getByRole('table', { name: 'Usage by group' });
    expect(within(table).getByText('Sales agent')).toBeInTheDocument();
    expect(within(table).getByText('67%')).toBeInTheDocument();
  });

  it('saves a view in this browser and exports the same query as CSV', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'prompt').mockReturnValue('Sales by agent');
    renderAt('/app/usage/explorer?metric=MESSAGES&groupBy=agent');
    await screen.findByText('300');

    await user.click(screen.getByRole('button', { name: 'Save view' }));
    expect(screen.getByRole('button', { name: 'Sales by agent' })).toBeInTheDocument();
    expect(JSON.parse(window.localStorage.getItem('usage-explorer-views'))).toEqual([{ name: 'Sales by agent', metric: 'MESSAGES', groupBy: 'agent', range: '30' }]);

    await user.click(screen.getByRole('button', { name: 'CSV' }));
    expect(calls.download[0][0]).toBe('/tenant/usage/explore.csv');
    expect(calls.download[0][2]).toMatchObject({ metric: 'MESSAGES', groupBy: 'agent' });
  });

  it('is accessible', async () => {
    const { container } = renderAt('/app/usage/explorer');
    await screen.findByText('300');
    expect(await a11yViolations(container)).toEqual([]);
  });

  it('opens an invoice window from a link, shows the over-plan charge, and a preset range drops the window', async () => {
    const user = userEvent.setup();
    renderAt('/app/usage/explorer?metric=MESSAGES&from=2026-11-01T00:00:00.000Z&to=2026-12-01T00:00:00.000Z');
    expect(await screen.findByText('Over-plan charge this month')).toBeInTheDocument();
    expect(screen.getByText(/1,600 of 1,000 included/)).toBeInTheDocument();
    expect(calls.get.at(-1).query).toMatchObject({ from: '2026-11-01T00:00:00.000Z', to: '2026-12-01T00:00:00.000Z' });
    await user.selectOptions(screen.getByLabelText('Range'), '7');
    expect(screen.getByTestId('where').textContent).not.toMatch(/from=/);
  });
});
