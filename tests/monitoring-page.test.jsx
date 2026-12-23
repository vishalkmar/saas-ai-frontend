import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import { FeedbackProvider } from '@/components/ui/feedback.jsx';
import { a11yViolations } from './a11y.js';

/** Phase 48.14 — monitoring: metrics, alarms, budgets, history. */
vi.mock('@/lib/permissions.js', async (original) => ({ ...(await original()), useCan: () => () => true }));

const sent = vi.hoisted(() => []);
vi.mock('@/lib/api-client.js', () => ({
  api: {
    get: vi.fn(async (path, options) => {
      if (path === '/tenant/usage/alarms') {
        return {
          data: {
            max: 20,
            alarms: [
              { id: 'al1', name: 'Storage 80% full', source: 'limit', limitKey: 'storage_bytes', limitLabel: 'Storage', comparator: 'ABOVE', threshold: 80, state: 'ALARM', enabled: true, isDefault: true, lastEvaluatedAt: '2026-12-21T10:00:00Z' },
              { id: 'al2', name: 'Budget', source: 'budget', comparator: 'ABOVE', threshold: 5_000_000, state: 'OK', enabled: true },
            ],
            history: [{ id: 'h1', alarmId: 'al1', alarmName: 'Storage 80% full', fromState: 'OK', toState: 'ALARM', value: 84, threshold: 80, at: '2026-12-21T09:55:00Z' }],
          },
        };
      }
      if (path === '/tenant/usage/explore') {
        return { data: { metric: { key: options.query.metric, label: options.query.metric, unit: 'x' }, total: 10, points: [{ bucket: '2026-12-20T00:00', values: { all: 10 } }], groups: [], meters: [] } };
      }
      return { data: {} };
    }),
    post: vi.fn(async (path, body) => {
      sent.push({ path, body });
      if (path.endsWith('/preview')) return { data: { points: [{ day: '2026-12-20', value: 40 }], threshold: body.threshold } };
      return { data: { id: 'new' } };
    }),
    patch: vi.fn(async () => ({ data: {} })),
    delete: vi.fn(async () => ({})),
  },
}));

const { MonitoringPage } = await import('@/pages/tenant/usage/MonitoringPage.jsx');

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <FeedbackProvider>
        <MemoryRouter>
          <MonitoringPage />
        </MemoryRouter>
      </FeedbackProvider>
    </QueryClientProvider>,
  );
}

describe('monitoring', () => {
  it('lists alarms with their state in words, budgets in rupees, and the history', async () => {
    const { container } = renderPage();
    expect((await screen.findAllByText('In alarm')).length).toBeGreaterThan(0);
    expect(screen.getByText(/Storage above 80% of the plan/)).toBeInTheDocument();
    expect(screen.getByText(/Estimated charges this month above ₹50,000/)).toBeInTheDocument();
    expect(screen.getByText(/Storage 80% full: OK →/)).toBeInTheDocument();
    expect(await a11yViolations(container)).toEqual([]);
  });

  it('creates a budget alarm, sending the budget in paise', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'New alarm' }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText('Name'), 'Monthly budget');
    await user.selectOptions(within(dialog).getByLabelText('Watch'), 'budget');
    await user.type(within(dialog).getByLabelText('Budget (₹)'), '45000');
    await user.click(within(dialog).getByRole('button', { name: 'Save alarm' }));
    expect(sent.find((call) => call.path === '/tenant/usage/alarms').body).toMatchObject({ name: 'Monthly budget', source: 'budget', threshold: 4_500_000 });
  });
});
