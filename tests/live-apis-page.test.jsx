import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FeedbackProvider } from '@/components/ui/feedback.jsx';
import { a11yViolations } from './a11y.js';

// Phase 40.6: these screens hide what the viewer may not do; this file is
// about the screen itself, so the viewer here may do everything.
vi.mock('@/lib/permissions.js', async (original) => ({ ...(await original()), useCan: () => () => true }));

/** Live API Integration (2026-11-18). The server is a small in-memory fake. */

const server = vi.hoisted(() => ({ items: [], posts: [], patches: [] }));

vi.mock('@/lib/api/tenant.js', () => ({
  useTenantOverview: () => ({
    isPending: false,
    error: null,
    data: { agents: { list: [{ id: 'agent-1', name: 'Support', isDefault: true }] } },
  }),
}));

vi.mock('@/lib/api-client.js', () => ({
  api: {
    get: vi.fn(async () => ({ data: { items: structuredClone(server.items) } })),
    post: vi.fn(async (path, body) => {
      server.posts.push({ path, body });
      if (path.endsWith('/test')) {
        return {
          data: {
            ok: true,
            status: 200,
            durationMs: 42,
            request: { url: 'https://api.shop.example/orders/A100' },
            text: '{ "status": "Shipped" }',
          },
        };
      }
      const item = { id: 'l1', enabled: false, lastStatus: null, calls: 0, ...body };
      server.items.push(item);
      return { data: item };
    }),
    patch: vi.fn(async (path, body) => {
      server.patches.push({ path, body });
      Object.assign(server.items[0], body);
      return { data: server.items[0] };
    }),
    delete: vi.fn(async () => ({ data: {} })),
  },
}));

const { LiveApisPage } = await import('@/pages/tenant/LiveApisPage.jsx');

function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <FeedbackProvider>
        <MemoryRouter>
          <LiveApisPage />
        </MemoryRouter>
      </FeedbackProvider>
    </QueryClientProvider>,
  );
}

const saved = {
  id: 'l1',
  name: 'Order status',
  description: 'Delivery status of an order, by its order number.',
  url: 'https://api.shop.example/orders/{{order_id}}',
  params: [{ name: 'order_id', description: 'The order number', required: true, example: 'A100' }],
  headers: [{ key: 'x-api-key', value: 'sk_l••••3456', stored: true }],
  responsePath: 'data',
  enabled: false,
  lastStatus: null,
  calls: 0,
};

beforeEach(() => {
  server.items = [];
  server.posts = [];
  server.patches = [];
});

describe('Live API Integration', () => {
  it('adds an API, offering the URL placeholder as a parameter', async () => {
    const user = userEvent.setup();
    mount();
    await user.click(await screen.findByRole('button', { name: /Add API/ }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText('Name'), 'Order status');
    await user.type(
      within(dialog).getByLabelText('When should the agent use it?'),
      'Delivery status of an order, by its order number.',
    );
    await user.type(
      within(dialog).getByLabelText('URL (GET)'),
      'https://api.shop.example/orders/{{{{order_id}}',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Add as parameters' }));
    await user.click(within(dialog).getByRole('button', { name: /Add header/ }));
    await user.type(within(dialog).getByLabelText('Header'), 'x-api-key');
    await user.type(within(dialog).getByLabelText('Value'), 'sk_live_secret');
    await user.click(within(dialog).getByRole('button', { name: 'Add API' }));

    expect(server.posts[0].body).toMatchObject({
      name: 'Order status',
      url: 'https://api.shop.example/orders/{{order_id}}',
      params: [{ name: 'order_id', required: true }],
      headers: [{ key: 'x-api-key', value: 'sk_live_secret' }],
    });
  });

  it('asks before switching on an API that was never tested', async () => {
    const user = userEvent.setup();
    server.items = [{ ...saved }];
    mount();
    await user.click(await screen.findByRole('switch', { name: 'Let the agent use Order status' }));
    expect(await screen.findByText('This API has not been tested')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Switch on anyway' }));
    expect(server.patches[0].body).toEqual({ enabled: true });
  });

  it('runs a test with the example value and shows what the agent reads', async () => {
    const user = userEvent.setup();
    server.items = [{ ...saved }];
    mount();
    await user.click(await screen.findByRole('button', { name: /Test/ }));
    expect(screen.getByLabelText('order_id *')).toHaveValue('A100');
    await user.click(screen.getByRole('button', { name: /Run test/ }));
    expect(server.posts.at(-1)).toEqual({
      path: '/training/agents/agent-1/live-apis/l1/test',
      body: { values: { order_id: 'A100' } },
    });
    expect(await screen.findByText('What the agent reads')).toBeInTheDocument();
    expect(screen.getByText('{ "status": "Shipped" }')).toBeInTheDocument();
  });

  it('is accessible', async () => {
    server.items = [{ ...saved, enabled: true, lastStatus: 200, calls: 3 }];
    mount();
    await screen.findByRole('heading', { name: 'Order status' });
    expect(await a11yViolations(document.body)).toEqual([]);
  });

  it('distinguishes a successful HTTP test from an enabled source', async () => {
    server.items = [{ ...saved, lastStatus: 200 }];
    mount();
    expect(await screen.findByText('No APIs are enabled for this agent')).toBeInTheDocument();
    expect(screen.getByText('Last HTTP status 200')).toBeInTheDocument();
    expect(screen.getByText(/Disabled — Playground/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'ask this agent in Playground' })).toHaveAttribute(
      'href',
      '/app/playground?agent=agent-1',
    );
    expect(await a11yViolations(document.body)).toEqual([]);
  });

  it('previews a question and enables the API only after an explicit click', async () => {
    const user = userEvent.setup();
    server.items = [{ ...saved, params: [], name: 'Users' }];
    mount();
    await user.click(await screen.findByRole('button', { name: /Test/ }));
    await user.type(screen.getByLabelText('Preview for a question (optional)'), 'Clementina DuBuque');
    await user.click(screen.getByRole('button', { name: /Run test/ }));
    await screen.findByText(/Connection succeeded. This API is still disabled/);
    expect(server.posts.at(-1).body).toEqual({ values: {}, question: 'Clementina DuBuque' });
    expect(server.patches).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'Enable for this agent' }));
    expect(await screen.findByRole('link', { name: 'Ask this agent in Playground' })).toHaveAttribute(
      'href',
      '/app/playground?agent=agent-1',
    );
    expect(server.patches).toEqual([
      { path: '/training/agents/agent-1/live-apis/l1', body: { enabled: true } },
    ]);
    await waitFor(() =>
      expect(screen.queryByText('No APIs are enabled for this agent')).not.toBeInTheDocument(),
    );
  });
});
