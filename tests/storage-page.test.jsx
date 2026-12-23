import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import { FeedbackProvider } from '@/components/ui/feedback.jsx';
import { a11yViolations } from './a11y.js';

/** Phase 48.10 — the storage dashboard. */

vi.mock('@/lib/permissions.js', async (original) => ({ ...(await original()), useCan: () => () => true }));

const MB = 1024 ** 2;
const server = vi.hoisted(() => ({ deleted: [] }));
const DATA = {
  breakdown: {
    totalBytes: 300 * MB,
    objects: 4,
    byCategory: [
      { category: 'VECTORS', bytes: 150 * MB, objects: 1 },
      { category: 'TRAINING_FILE', bytes: 100 * MB, objects: 2 },
      { category: 'LEARNED_TEXT', bytes: 50 * MB, objects: 1 },
    ],
    byContentClass: [
      { contentClass: 'PDF', bytes: 200 * MB, objects: 2 },
      { contentClass: 'WEB_PAGE', bytes: 100 * MB, objects: 2 },
    ],
    byAgent: [
      { agentId: 'a1', name: 'Sales agent', deleted: false, bytes: 250 * MB, objects: 3 },
      { agentId: 'a2', name: 'Old agent', deleted: true, bytes: 50 * MB, objects: 1 },
    ],
    byPerson: [
      { type: 'MEMBER', id: 'u1', name: 'Priya Shah', bytes: 100 * MB, objects: 2 },
      { type: 'SYSTEM', id: null, name: 'Automatic (training, syncs)', bytes: 200 * MB, objects: 2 },
    ],
  },
  growth: [
    { day: '2026-12-20', totalBytes: 200 * MB, approximate: true, byCategory: { VECTORS: 100 * MB, TRAINING_FILE: 100 * MB } },
    { day: '2026-12-21', totalBytes: 300 * MB, approximate: false, byCategory: { VECTORS: 150 * MB, TRAINING_FILE: 100 * MB, LEARNED_TEXT: 50 * MB } },
  ],
  largest: [
    { id: 'o1', name: 'catalogue.pdf', category: 'TRAINING_FILE', contentClass: 'PDF', bytes: 80 * MB, ownerType: 'data_source', ownerId: 'ds1', createdAt: '2026-12-01T00:00:00Z' },
    { id: 'o2', name: 'Logo', category: 'BOT_MEDIA', contentClass: 'IMAGE', bytes: 2 * MB, ownerType: 'bot_media', ownerId: 'bm1', createdAt: '2026-12-02T00:00:00Z' },
  ],
  recent: [{ change: 'added', id: 'o1', name: 'catalogue.pdf', category: 'TRAINING_FILE', bytes: 80 * MB, at: '2026-12-21T10:00:00Z' }],
  limit: { value: 1024 * MB, unlimited: false, mode: 'HARD' },
};

vi.mock('@/lib/api-client.js', () => ({
  api: {
    get: vi.fn(async () => ({ data: DATA })),
    delete: vi.fn(async (path) => {
      server.deleted.push(path);
      return {};
    }),
  },
}));

const { StoragePage } = await import('@/pages/tenant/usage/StoragePage.jsx');

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <FeedbackProvider>
        <MemoryRouter>
          <StoragePage />
        </MemoryRouter>
      </FeedbackProvider>
    </QueryClientProvider>,
  );
}

describe('the storage page', () => {
  it('explains every byte: totals, growth, and each breakdown in plain words', async () => {
    const user = userEvent.setup();
    renderPage();
    expect(await screen.findByText('300 MB')).toBeInTheDocument();
    expect(screen.getByText('of 1.0 GB')).toBeInTheDocument();
    expect(screen.getByText('724 MB')).toBeInTheDocument(); // free
    expect(screen.getByText('earlier days estimated from when items were added')).toBeInTheDocument();

    expect(screen.getByRole('group', { name: /Storage over the last 2 days, now 300 MB/ })).toBeInTheDocument();
    expect(screen.getByText('Limit 1.0 GB')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Table' })[0]);
    expect(screen.getAllByText('150 MB').length).toBeGreaterThan(0);

    expect(within(screen.getByRole('list', { name: 'Storage by category' })).getByText('Search index')).toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: 'Storage by type of content' })).getByText('Web pages')).toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: 'Storage by agent' })).getByText('deleted agent')).toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: 'Storage by who added it' })).getByText('Priya Shah')).toBeInTheDocument();
  });

  it('frees space from the largest items, after asking', async () => {
    const user = userEvent.setup();
    renderPage();
    const table = await screen.findByRole('table', { name: 'Largest stored items' });
    const row = within(table).getByText('catalogue.pdf').closest('tr');
    await user.click(within(row).getByRole('button', { name: 'Delete' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));
    expect(server.deleted).toEqual(['/tenant/data-sources/ds1']);
    expect(await screen.findByText('catalogue.pdf deleted. 80 MB freed.')).toBeInTheDocument();
    // Bot media has no delete here.
    const media = within(table).getByText('Logo').closest('tr');
    expect(within(media).queryByRole('button', { name: 'Delete' })).toBeNull();
  });

  it('is accessible', async () => {
    const { container } = renderPage();
    await screen.findByText('300 MB');
    expect(await a11yViolations(container)).toEqual([]);
  });
});
