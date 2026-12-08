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

/** AI Questions Training (2026-11-18). The server is a small in-memory fake. */

const server = vi.hoisted(() => ({ items: [], posts: [] }));

vi.mock('@/lib/api/tenant.js', () => ({
  useTenantOverview: () => ({
    isPending: false,
    error: null,
    data: { agents: { list: [{ id: 'agent-1', name: 'Support', isDefault: true }] } },
  }),
}));

vi.mock('@/lib/api-client.js', () => {
  const counts = () => ({
    DRAFT: server.items.filter((i) => i.status === 'DRAFT').length,
    PUBLISHED: server.items.filter((i) => i.status === 'PUBLISHED').length,
  });
  const api = {
    get: vi.fn(async (path, { query } = {}) => {
      const items = server.items.filter((i) => !query?.status || i.status === query.status);
      return { data: { items, total: items.length, counts: counts() } };
    }),
    post: vi.fn(async (path, body, options) => {
      server.posts.push({ path, body, options });
      if (path.endsWith('/answers')) {
        const item = {
          id: `a${server.items.length + 1}`,
          status: 'PUBLISHED',
          source: 'manual',
          hits: 0,
          ...body,
        };
        server.items.push(item);
        return { data: item };
      }
      if (path.endsWith('/bulk')) {
        server.items.push({
          id: 'b1',
          question: 'Do you take UPI?',
          answer: 'Yes',
          variations: [],
          status: 'DRAFT',
          source: 'bulk',
          hits: 0,
        });
        return { data: { added: 1, duplicates: 0, skipped: 0, status: 'DRAFT' } };
      }
      if (path.endsWith('/status')) {
        for (const item of server.items)
          {if (body.allDrafts ? item.status === 'DRAFT' : body.ids.includes(item.id))
            {item.status = body.status;}}
        return { data: { updated: 1, status: body.status } };
      }
      if (path.endsWith('/test')) {
        return {
          data: {
            matched: true,
            score: 0.92,
            matchedText: 'What are your timings?',
            answer: { ...server.items[0] },
          },
        };
      }
      if (path.endsWith('/import')) return { data: { added: 3, duplicates: 1, skipped: 0, status: 'DRAFT' } };
      return { data: {} };
    }),
    patch: vi.fn(async () => ({ data: {} })),
    delete: vi.fn(async () => ({ data: {} })),
  };
  return { api, apiRequest: vi.fn(), getAccessToken: () => 'token' };
});

const { AnswersPage } = await import('@/pages/tenant/AnswersPage.jsx');

function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <FeedbackProvider>
        <MemoryRouter>
          <AnswersPage />
        </MemoryRouter>
      </FeedbackProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  server.items = [];
  server.posts = [];
});

describe('AI Questions Training', () => {
  it('adds a question with a variation, then shows it as published', async () => {
    const user = userEvent.setup();
    mount();
    expect(await screen.findByText('No trained questions yet')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Add question/ }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText('Question'), 'What are your timings?');
    await user.type(within(dialog).getByLabelText('Answer'), '10am to 7pm');
    await user.type(within(dialog).getByLabelText('Add a variation'), 'When are you open?{Enter}');
    await user.click(within(dialog).getByRole('button', { name: 'Add and publish' }));

    expect(server.posts[0]).toMatchObject({
      path: '/training/agents/agent-1/answers',
      body: { question: 'What are your timings?', answer: '10am to 7pm', variations: ['When are you open?'] },
    });
    const heading = await screen.findByRole('heading', { name: 'What are your timings?' });
    expect(within(heading.closest('li')).getByText('Published')).toBeInTheDocument();
  });

  it('pastes pairs as drafts, then publishes them all', async () => {
    const user = userEvent.setup();
    mount();
    await user.click(await screen.findByRole('button', { name: /Bulk add/ }));
    await user.type(screen.getByLabelText('Questions and answers'), 'Q: Do you take UPI?{Enter}A: Yes');
    await user.click(screen.getByRole('button', { name: 'Add as drafts' }));
    expect(server.posts.at(-1).body).toEqual({ text: 'Q: Do you take UPI?\nA: Yes' });

    expect(await screen.findByText(/waiting for review/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Publish all/ }));
    expect(server.posts.at(-1).body).toEqual({ allDrafts: true, status: 'PUBLISHED' });
    await waitFor(() => expect(screen.queryByText(/waiting for review/)).toBeNull());
  });

  it('imports a file as its bytes, and tests a question', async () => {
    const user = userEvent.setup();
    server.items = [
      {
        id: 'a1',
        question: 'What are your timings?',
        answer: '10 to 7',
        variations: [],
        status: 'PUBLISHED',
        source: 'manual',
        hits: 2,
      },
    ];
    mount();

    await user.click(await screen.findByRole('button', { name: /^Import/ }));
    const file = new File(['Question,Answer\nQ,A'], 'answers.csv', { type: 'text/csv' });
    await user.upload(screen.getByLabelText('Questions file'), file);
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Import' }));
    const sent = server.posts.at(-1);
    expect(sent.path).toBe('/training/agents/agent-1/answers/import');
    expect(sent.body).toBe(file);
    expect(sent.options).toMatchObject({ binary: true, query: { filename: 'answers.csv' } });

    await user.type(screen.getByLabelText('Try a question'), 'timings kya hai');
    await user.click(screen.getByRole('button', { name: /Test/ }));
    expect(await screen.findByText(/Matches “What are your timings\?” \(92%\)/)).toBeInTheDocument();
  });

  it('is accessible', async () => {
    server.items = [
      {
        id: 'a1',
        question: 'Timings?',
        answer: '10 to 7',
        variations: ['Hours'],
        status: 'DRAFT',
        source: 'import',
        hits: 0,
      },
    ];
    mount();
    await screen.findByRole('heading', { name: 'Timings?' });
    expect(await a11yViolations(document.body)).toEqual([]);
  });
});
