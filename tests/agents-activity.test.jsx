import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import { FeedbackProvider } from '@/components/ui/feedback.jsx';
import { a11yViolations } from './a11y.js';

/** Phase 48.12 — agents' usage and the activity log. */

const calls = vi.hoisted(() => []);
const row = (id, overrides = {}) => ({
  id,
  at: '2026-12-21T10:00:00Z',
  metric: 'MESSAGES',
  metricLabel: 'Messages',
  quantity: 1,
  unit: 'messages',
  feature: 'CHAT',
  channel: 'widget',
  agent: { id: 'a1', name: 'Sales agent' },
  who: { type: 'END_USER', name: 'A customer' },
  ...overrides,
});

vi.mock('@/lib/api-client.js', () => ({
  api: {
    get: vi.fn(async (path, options) => {
      calls.push({ path, query: options?.query });
      if (path === '/tenant/usage/agents') {
        return {
          data: {
            period: { start: '2026-12-10T00:00:00Z', end: '2027-01-10T00:00:00Z' },
            agents: [
              { id: 'a1', name: 'Sales agent', deleted: false, usage: { MESSAGES: 900, API_CALLS: 40 }, storageBytes: 5 * 1024 ** 2 },
              { id: 'a2', name: 'Old agent', deleted: true, usage: { MESSAGES: 100 }, storageBytes: 0 },
            ],
          },
        };
      }
      if (path === '/tenant/usage/activity') {
        if (options.query.cursor) return { data: [row('r3', { who: { type: 'MEMBER', name: 'Priya Shah' } })], nextCursor: null };
        return { data: [row('r1'), row('r2', { who: { type: 'API_KEY', name: 'API key: Website' } })], nextCursor: 'next' };
      }
      return { data: {} };
    }),
  },
}));

const { AgentsUsagePage } = await import('@/pages/tenant/usage/AgentsUsagePage.jsx');
const { ActivityPage } = await import('@/pages/tenant/usage/ActivityPage.jsx');

function renderAt(path) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <FeedbackProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/app/usage/agents" element={<AgentsUsagePage />} />
            <Route path="/app/usage/activity" element={<ActivityPage />} />
          </Routes>
        </MemoryRouter>
      </FeedbackProvider>
    </QueryClientProvider>,
  );
}

describe('agents', () => {
  it('lists every agent with its usage, deleted ones marked', async () => {
    renderAt('/app/usage/agents');
    const table = await screen.findByRole('table', { name: 'Usage by agent' });
    expect(within(table).getByRole('link', { name: 'Sales agent' })).toHaveAttribute('href', '/app/usage/agents/a1');
    expect(within(table).getByText('900')).toBeInTheDocument();
    expect(within(table).getByText('deleted')).toBeInTheDocument();
    expect(within(table).getByText('5.0 MB')).toBeInTheDocument();
  });
});

describe('activity', () => {
  it('shows who used what, filters through the address, and loads older rows', async () => {
    const user = userEvent.setup();
    const { container } = renderAt('/app/usage/activity?agentId=a1');
    expect(await screen.findAllByText('A customer')).toHaveLength(1);
    expect(screen.getByText('API key: Website')).toBeInTheDocument();
    expect(calls.at(-1).query).toMatchObject({ agentId: 'a1' });

    await user.click(screen.getByRole('button', { name: 'Show older' }));
    expect(await screen.findByText('Priya Shah')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show older' })).toBeNull();

    await user.selectOptions(screen.getByLabelText('Who'), 'MEMBER');
    expect(calls.at(-1).query).toMatchObject({ agentId: 'a1', actorType: 'MEMBER' });
    expect(await a11yViolations(container)).toEqual([]);
  });
});
