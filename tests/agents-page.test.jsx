import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FeedbackProvider } from '@/components/ui/feedback.jsx';
import { a11yViolations } from './a11y.js';

// Phase 40.6: these screens hide what the viewer may not do; this file is
// about the screen itself, so the viewer here may do everything.
vi.mock('@/lib/permissions.js', async (original) => ({ ...(await original()), useCan: () => () => true }));

/** My AI Agents (2026-12-07). The server is a small in-memory fake. */

const server = vi.hoisted(() => ({ agents: [], limit: 5, posts: [] }));

const agent = (id, name, extra = {}) => ({
  id,
  name,
  slug: name.toLowerCase(),
  description: null,
  status: 'DRAFT',
  isDefault: false,
  lastTrainedAt: null,
  createdAt: '2026-12-07T10:00:00.000Z',
  counts: { documents: 3, answers: 1, liveApis: 0, conversations: 7 },
  keys: [{ id: `${id}-k`, name: 'k', type: 'LIVE', keyPrefix: 'sk_live_abcd1234', lastUsedAt: null }],
  testKey: null,
  liveKey: { id: `${id}-k`, name: 'k', type: 'LIVE', keyPrefix: 'sk_live_abcd1234', lastUsedAt: null, createdAt: '2026-12-07T10:00:00.000Z' },
  ...extra,
});

vi.mock('@/lib/api-client.js', () => ({
  api: {
    get: vi.fn(async () => ({ data: { agents: server.agents, limit: server.limit, max: 5 } })),
    post: vi.fn(async (path, body) => {
      server.posts.push({ path, body });
      const made = agent('new-1', body.name, { keys: [], liveKey: null });
      server.agents.push(made);
      return {
        data: {
          agent: made,
          secrets: [
            { id: 's1', type: 'TEST', key: 'sk_test_SECRET_ONE' },
            { id: 's2', type: 'LIVE', key: 'sk_live_SECRET_TWO' },
          ],
        },
      };
    }),
    patch: vi.fn(async () => ({ data: {} })),
    delete: vi.fn(async () => ({ data: {} })),
  },
}));

const { AgentsPage } = await import('@/pages/tenant/AgentsPage.jsx');

function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <FeedbackProvider>
        <MemoryRouter>
          <AgentsPage />
        </MemoryRouter>
      </FeedbackProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  server.agents = [agent('a1', 'Support', { isDefault: true })];
  server.limit = 5;
  server.posts = [];
});

describe('My AI Agents', () => {
  it('lists each AI as a table row with its id, one live and one test key, numbers and a Train button', async () => {
    mount();
    const card = (await screen.findByText('Support')).closest('tr');
    expect(within(card).getByText('a1')).toBeInTheDocument();
    expect(within(card).getByText('sk_live_abcd1234…')).toBeInTheDocument();
    expect(within(card).getByText('7')).toBeInTheDocument();
    // No test key yet: the row says so and offers to create one.
    expect(within(card).getByText('None')).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: /create support's test key/i })).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: /replace support's live key/i })).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: /train/i })).toHaveAttribute(
      'href',
      '/app/training?agent=a1',
    );
    expect(screen.getByText('1 of 5 used')).toBeInTheDocument();
  });

  it('creates an AI and shows its keys once, with a way straight to training', async () => {
    const user = userEvent.setup();
    mount();
    await user.click(await screen.findByRole('button', { name: /create ai/i }));
    const form = await screen.findByRole('dialog', { name: /create a new ai/i });
    await user.type(within(form).getByLabelText(/ai name/i), 'Sales Bot');
    await user.click(within(form).getByRole('button', { name: /^create ai$/i }));

    expect(server.posts).toEqual([{ path: '/ai-agents', body: { name: 'Sales Bot' } }]);
    const dialog = await screen.findByRole('dialog', { name: /sales bot — your credentials/i });
    expect(within(dialog).getByText('sk_test_SECRET_ONE')).toBeInTheDocument();
    expect(within(dialog).getByText('sk_live_SECRET_TWO')).toBeInTheDocument();
    expect(within(dialog).getByText('new-1')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /train this ai/i })).toBeInTheDocument();
  });

  it('stops offering a new AI at the limit, and says why', async () => {
    server.limit = 1;
    mount();
    expect(await screen.findByRole('button', { name: /create ai/i })).toBeDisabled();
    expect(screen.getByText(/your plan allows 1 ai agent/i)).toBeInTheDocument();
  });

  it('has no axe violations', async () => {
    const { container } = mount();
    await screen.findByText('Support');
    expect(await a11yViolations(container)).toEqual([]);
  });
});
