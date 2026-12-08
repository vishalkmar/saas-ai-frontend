import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { a11yViolations } from './a11y.js';

/**
 * Phase 35 — the Data Sources and Team pages, which had no tests of their own.
 *
 * Both remove things that cannot be brought back: a document the agent
 * answers from, a colleague who is signed out on the spot. Since Phase 34 that
 * goes through a real confirmation that says what will be lost; these check
 * that Cancel removes nothing, Remove removes the right thing, and the page
 * says it worked.
 */

const calls = vi.hoisted(() => ({ deleted: [], removed: [] }));

vi.mock('@/lib/api/training.js', async (original) => ({
  ...(await original()),
  useDataSources: () => ({
    data: {
      data: [
        {
          id: 's-1',
          name: 'handbook.pdf',
          type: 'PDF',
          status: 'INDEXED',
          statusMessage: null,
          sizeBytes: 204_800,
          chunkCount: 42,
          createdAt: '2026-11-10T09:00:00Z',
        },
      ],
      storage: { usedBytes: 204_800, limitMb: 500, unlimited: false },
    },
    isPending: false,
    isLoading: false,
    error: null,
    refetch: () => {},
  }),
  useIngestionJobs: () => ({
    data: { data: [], summary: { active: 0 } },
    isPending: false,
    isLoading: false,
  }),
  useRetryJob: () => ({ mutateAsync: async () => {}, isPending: false }),
  useDeleteSource: () => ({
    mutateAsync: async (id) => {
      calls.deleted.push(id);
    },
    isPending: false,
  }),
}));

vi.mock('@/lib/api/tenant.js', async (original) => ({
  ...(await original()),
  useTeam: () => ({
    data: {
      data: [
        {
          id: 'u-1',
          email: 'meera@acme.test',
          firstName: 'Meera',
          lastName: 'Nair',
          role: 'OWNER',
          status: 'ACTIVE',
        },
        {
          id: 'u-2',
          email: 'ravi@acme.test',
          firstName: 'Ravi',
          lastName: 'Shah',
          role: 'EDITOR',
          status: 'ACTIVE',
        },
      ],
      seats: { used: 2, limit: 5 },
    },
    isPending: false,
    error: null,
    refetch: () => {},
  }),
  // Phase 40.6: until the workspace's roles load, the built-in three are offered.
  useTenantRoles: () => ({ data: undefined }),
  useChangeRole: () => ({ mutateAsync: async () => {}, isPending: false }),
  useInviteMember: () => ({
    mutateAsync: async () => {},
    mutate: () => {},
    isPending: false,
    isError: false,
  }),
  useResendInvite: () => ({ mutateAsync: async () => {}, isPending: false }),
  useRemoveMember: () => ({
    mutateAsync: async (id) => {
      calls.removed.push(id);
    },
    isPending: false,
  }),
}));

vi.mock('@/lib/auth-context.jsx', async (original) => ({
  ...(await original()),
  useAuth: () => ({
    user: {
      id: 'u-1',
      role: 'OWNER',
      permissions: [
        'team:read',
        'team:manage',
        'knowledge:read',
        'knowledge:add',
        'knowledge:delete',
        'knowledge:reindex',
      ],
    },
    tenant: { id: 't-1' },
  }),
}));

const { FeedbackProvider } = await import('@/components/ui/feedback.jsx');
const { KnowledgePage } = await import('@/pages/tenant/KnowledgePage.jsx');
const { TeamPage } = await import('@/pages/tenant/TeamPage.jsx');

const show = (ui) =>
  render(
    <MemoryRouter>
      <FeedbackProvider>{ui}</FeedbackProvider>
    </MemoryRouter>,
  );

beforeEach(() => {
  calls.deleted = [];
  calls.removed = [];
});

describe('Data Sources', () => {
  it('says what the page is for, with the count beside the title', async () => {
    const { container } = show(<KnowledgePage />);
    expect(screen.getByRole('heading', { level: 1, name: 'Data Sources' })).toBeInTheDocument();
    expect(screen.getByText(/Everything your agent answers from/)).toBeInTheDocument();
    expect(screen.getByText(/1 source/)).toBeInTheDocument();
    expect(await a11yViolations(container)).toEqual([]);
  });

  it('removes a document only after a confirmation that says what is lost', async () => {
    const user = userEvent.setup();
    show(<KnowledgePage />);

    await user.click(screen.getByRole('button', { name: /Remove/ }));
    const dialog = screen.getByRole('dialog', { name: 'Remove handbook.pdf?' });
    expect(dialog).toHaveAccessibleDescription(/stops answering from it/);

    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(calls.deleted).toEqual([]);

    await user.click(screen.getByRole('button', { name: /Remove/ }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remove' }));
    expect(calls.deleted).toEqual(['s-1']);
    expect(await screen.findByText('Removed handbook.pdf')).toBeInTheDocument();
  });
});

describe('Team', () => {
  it('says what the page is for, and the seats used', async () => {
    const { container } = show(<TeamPage />);
    expect(screen.getByRole('heading', { level: 1, name: 'Team' })).toBeInTheDocument();
    expect(screen.getByText(/what each person may change/)).toBeInTheDocument();
    expect(screen.getByText('2 of 5 seats')).toBeInTheDocument();
    expect(await a11yViolations(container)).toEqual([]);
  });

  it('removes a colleague only after saying they are signed out at once', async () => {
    const user = userEvent.setup();
    show(<TeamPage />);

    // The owner cannot remove themselves; there is one Remove, for Ravi.
    await user.click(screen.getByRole('button', { name: 'Remove' }));
    const dialog = screen.getByRole('dialog', { name: 'Remove Ravi Shah?' });
    expect(dialog).toHaveAccessibleDescription(/signed out immediately/);

    await user.click(within(dialog).getByRole('button', { name: 'Remove' }));
    expect(calls.removed).toEqual(['u-2']);
    expect(await screen.findByText('Removed Ravi Shah')).toBeInTheDocument();
  });
});
