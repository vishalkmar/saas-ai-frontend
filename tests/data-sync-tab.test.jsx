import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { FeedbackProvider } from '@/components/ui/feedback.jsx';
import { a11yViolations } from './a11y.js';

/** Data Sync (2026-12-11): the tab that keeps an agent in step with the customer's platform. */

vi.mock('@/lib/permissions.js', async (original) => ({ ...(await original()), useCan: () => () => true }));
vi.mock('@/lib/api/answers.js', () => ({
  useAgentChoice: () => ({ agentId: 'a1', agents: [{ id: 'a1', name: 'Shop AI' }], isPending: false }),
}));

const server = vi.hoisted(() => ({ posts: [], key: null }));

vi.mock('@/lib/api-client.js', () => ({
  api: {
    get: vi.fn(async (path) => {
      if (path.endsWith('/records')) {
        return { data: [{ id: 'r1', externalId: 'sku-1', name: 'Blue mug', status: 'INDEXED', url: 'javascript:alert(1)', updatedAt: '2026-12-11T10:00:00Z' }] };
      }
      return {
        data: {
          push: {
            endpoint: 'https://api.example.com/v1/knowledge/records',
            key: server.key,
            limits: { recordsPerCall: 200, recordsPerAgent: 20000 },
          },
          syncs: [
            { id: 'p', kind: 'PUSH', name: 'Push API', status: 'ACTIVE', recordCount: 12, config: {} },
            {
              id: 's1',
              kind: 'URL',
              name: 'Products feed',
              status: 'ACTIVE',
              interval: 'hourly',
              recordCount: 40,
              config: { hasSecret: true },
              lastRunAt: '2026-12-11T09:00:00Z',
              lastResult: { ok: true, fetched: 40, created: 2, updated: 1, unchanged: 37, removed: 0 },
            },
          ],
        },
      };
    }),
    post: vi.fn(async (path, body) => {
      server.posts.push({ path, body });
      if (path.endsWith('/key')) return { data: { key: 'sk_live_SYNC_SECRET', keyPrefix: 'sk_live_SYNC' } };
      if (path.endsWith('/preview')) {
        return { data: { found: 1, sample: [{ id: 'p1', title: 'Lamp', content: 'A lamp', url: null, fields: {} }] } };
      }
      return { data: {} };
    }),
    patch: vi.fn(async () => ({ data: {} })),
    delete: vi.fn(async () => ({ data: {} })),
  },
}));

const { DataSyncTab } = await import('@/pages/tenant/DataSyncTab.jsx');

function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <FeedbackProvider>
        <MemoryRouter>
          <DataSyncTab />
        </MemoryRouter>
      </FeedbackProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  server.posts = [];
  server.key = null;
});

describe('Data Sync', () => {
  it('shows the push endpoint, the record count and each scheduled sync', async () => {
    mount();
    expect(await screen.findByText('https://api.example.com/v1/knowledge/records')).toBeInTheDocument();
    expect(screen.getByText('12 records')).toBeInTheDocument();
    const row = screen.getByText('Products feed').closest('tr');
    expect(within(row).getByText(/40 read · 2 new · 1 changed · 0 removed/)).toBeInTheDocument();
  });

  it('shows a new sync key once, after it is made', async () => {
    const user = userEvent.setup();
    mount();
    await user.click(await screen.findByRole('button', { name: /create sync key/i }));
    expect(await screen.findByText('sk_live_SYNC_SECRET')).toBeInTheDocument();
    expect(screen.getByText(/shown only once/i)).toBeInTheDocument();
    expect(server.posts).toEqual([{ path: '/data-sync/agents/a1/key', body: {} }]);
  });

  it('tests a URL feed before adding it, with the mapping as typed', async () => {
    const user = userEvent.setup();
    mount();
    await user.type(await screen.findByLabelText('Address'), 'https://api.shop.test/products');
    await user.type(screen.getByLabelText(/records path/i), 'data.items');
    await user.click(screen.getAllByRole('button', { name: 'Test it' })[0]);
    expect(await screen.findByText(/Found 1 record/)).toBeInTheDocument();
    expect(server.posts[0]).toEqual({
      path: '/data-sync/agents/a1/preview',
      body: { kind: 'URL', url: 'https://api.shop.test/products', recordsPath: 'data.items', idField: 'id' },
    });
  });

  it('never renders a record link that could run script', async () => {
    mount();
    const title = await screen.findByText('Blue mug');
    expect(title.closest('a')).toBeNull();
  });

  it('has no axe violations', async () => {
    const { container } = mount();
    await screen.findByText('Products feed');
    expect(await a11yViolations(container)).toEqual([]);
  });
});
