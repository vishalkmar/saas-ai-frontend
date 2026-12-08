import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Phase 40.6 — a workspace's own roles: the Team screen offers them, the
 * roles editor builds them from the catalogue, and a member's page shows
 * exactly what they can do.
 */

const CUSTOM = '44444444-4444-4444-8444-444444444444';
const state = vi.hoisted(() => ({ permissions: [], created: [], changed: [], invited: [], sets: [] }));

const roles = [
  {
    id: 'OWNER',
    name: 'Owner',
    description: 'Everything.',
    system: true,
    permissions: ['team:manage', 'billing:read'],
    members: [{ id: 'u-1' }],
  },
  {
    id: 'EDITOR',
    name: 'Editor',
    description: 'Content.',
    system: true,
    permissions: ['inbox:read'],
    members: [],
  },
  {
    id: 'DEVELOPER',
    name: 'Developer',
    description: 'Keys.',
    system: true,
    permissions: ['api_keys:read'],
    members: [],
  },
  {
    id: CUSTOM,
    name: 'Support Lead',
    description: 'Runs the inbox.',
    system: false,
    permissions: ['inbox:read', 'inbox:reply'],
    members: [{ id: 'u-2' }],
  },
];

const catalogue = {
  resources: [
    {
      key: 'inbox',
      label: 'Inbox',
      description: 'Conversations.',
      actions: [
        { key: 'read', label: 'Read conversations', level: 'read', permission: 'inbox:read' },
        { key: 'reply', label: 'Reply', level: 'write', permission: 'inbox:reply' },
      ],
    },
    {
      key: 'billing',
      label: 'Billing',
      description: 'Money.',
      actions: [{ key: 'read', label: 'View invoices', level: 'read', permission: 'billing:read' }],
    },
  ],
};

vi.mock('@/lib/api/tenant.js', async (original) => ({
  ...(await original()),
  useTeam: () => ({
    data: {
      data: [
        {
          id: 'u-1',
          email: 'me@co.test',
          firstName: 'Meera',
          lastName: 'Nair',
          role: 'OWNER',
          roleId: 'OWNER',
          roleName: 'Owner',
          status: 'ACTIVE',
        },
        {
          id: 'u-2',
          email: 'ravi@co.test',
          firstName: 'Ravi',
          lastName: 'Shah',
          role: 'EDITOR',
          roleId: CUSTOM,
          roleName: 'Support Lead',
          customRole: true,
          status: 'ACTIVE',
        },
      ],
      seats: { used: 2, limit: 5 },
    },
    isPending: false,
    error: null,
    refetch: () => {},
  }),
  useTenantRoles: () => ({ data: roles, isLoading: false, error: null }),
  useTenantRole: (id) => ({ data: roles.find((role) => role.id === id), isPending: false, error: null }),
  useTenantCatalogue: () => ({ data: catalogue, isPending: false, error: null }),
  useCreateTenantRole: () => ({
    mutateAsync: async (body) => {
      state.created.push(body);
      return { id: 'new-role', name: body.name };
    },
    isPending: false,
    reset: () => {},
  }),
  useUpdateTenantRole: () => ({ mutateAsync: async () => ({}), isPending: false, reset: () => {} }),
  useDeleteTenantRole: () => ({ mutateAsync: async () => ({}), isPending: false }),
  useChangeRole: () => ({
    mutateAsync: async (body) => state.changed.push(body),
    isPending: false,
  }),
  useInviteMember: () => ({
    mutateAsync: async (body) => {
      state.invited.push(body);
      return {
        data: {
          id: 'u-9',
          firstName: body.firstName,
          lastName: body.lastName,
          email: body.email,
          temporaryPassword: 'Abcd-Efgh-Jkmn-Pqrs',
        },
      };
    },
    isPending: false,
  }),
  useSetMemberPermissions: () => ({
    mutate: (body, options) => {
      state.sets.push(body);
      options?.onSuccess?.();
    },
    isPending: false,
  }),
  useResendInvite: () => ({ mutateAsync: async () => {}, isPending: false }),
  useRemoveMember: () => ({ mutateAsync: async () => {}, isPending: false }),
  useMemberAccess: () => ({
    isLoading: false,
    error: null,
    data: {
      id: 'u-2',
      name: 'Ravi Shah',
      email: 'ravi@co.test',
      status: 'ACTIVE',
      role: { id: CUSTOM, name: 'Support Lead', system: false },
      permissions: ['inbox:read', 'inbox:reply'],
      resources: [
        {
          key: 'inbox',
          label: 'Inbox',
          actions: [
            { permission: 'inbox:read', label: 'Read conversations', level: 'read', via: ['Support Lead'] },
            { permission: 'inbox:update', label: 'Assign and close', level: 'write', via: [] },
          ],
        },
      ],
    },
  }),
}));

vi.mock('@/lib/auth-context.jsx', async (original) => ({
  ...(await original()),
  useAuth: () => ({
    user: { id: 'u-1', role: 'OWNER', permissions: state.permissions },
    tenant: { id: 't-1' },
  }),
}));

const { FeedbackProvider } = await import('@/components/ui/feedback.jsx');
const { TeamPage } = await import('@/pages/tenant/TeamPage.jsx');
const { TeamRoleEditor, TeamRolesPage, TeamMemberPage } = await import('@/pages/tenant/TeamRolesPages.jsx');

function show(ui, path, pattern) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <FeedbackProvider>
          <Routes>
            <Route path={pattern} element={ui} />
            <Route path="/app/team/roles/:id" element={<h1>Role page</h1>} />
          </Routes>
        </FeedbackProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  Object.assign(state, {
    permissions: ['team:read', 'team:manage', 'inbox:read', 'inbox:reply'],
    created: [],
    changed: [],
    invited: [],
    sets: [],
  });
});

describe('adding somebody in one form (Phase 40.8)', () => {
  it('sends name, phone, a new role by name and a password, then shows the password once', async () => {
    const user = userEvent.setup();
    show(<TeamPage />, '/app/team', '/app/team');
    await user.click(screen.getByRole('button', { name: 'Add member' }));
    await user.type(screen.getByLabelText('First name'), 'Kiran');
    await user.type(screen.getByLabelText('Last name'), 'Rao');
    await user.type(screen.getByLabelText('Email'), 'kiran@co.test');
    await user.type(screen.getByLabelText(/^Phone/), '98450 12345');
    await user.selectOptions(screen.getByLabelText('Role'), '__new__');
    await user.type(screen.getByLabelText('New role name'), 'Chat agent');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(state.invited).toEqual([
      {
        firstName: 'Kiran',
        lastName: 'Rao',
        email: 'kiran@co.test',
        phone: '98450 12345',
        newRoleName: 'Chat agent',
        setup: 'password',
      },
    ]);
    expect(await screen.findByText('Abcd-Efgh-Jkmn-Pqrs')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Set their permissions' })).toHaveAttribute(
      'href',
      '/app/team/u-9?edit=permissions',
    );
  });

  it('sends an emailed invitation without a password', async () => {
    const user = userEvent.setup();
    show(<TeamPage />, '/app/team', '/app/team');
    await user.click(screen.getByRole('button', { name: 'Add member' }));
    await user.type(screen.getByLabelText('First name'), 'A');
    await user.type(screen.getByLabelText('Last name'), 'B');
    await user.type(screen.getByLabelText('Email'), 'ab@co.test');
    await user.click(screen.getByLabelText('Email them an invitation'));
    await user.click(screen.getByRole('button', { name: 'Send invitation' }));
    expect(state.invited).toEqual([
      { firstName: 'A', lastName: 'B', email: 'ab@co.test', role: 'EDITOR', setup: 'invite' },
    ]);
  });

  it('offers Permissions on each colleague’s row', () => {
    show(<TeamPage />, '/app/team', '/app/team');
    expect(screen.getByRole('link', { name: 'Manage permissions for Ravi Shah' })).toHaveAttribute(
      'href',
      '/app/team/u-2?edit=permissions',
    );
  });
});

describe('one member’s own permissions (Phase 40.8)', () => {
  it('opens ready to change from "Manage permissions", and saves the difference from the role', async () => {
    state.permissions.push('inbox:update'); // adding needs the viewer to hold it
    const user = userEvent.setup();
    show(<TeamMemberPage />, '/app/team/u-2?edit=permissions', '/app/team/:id');
    await user.click(screen.getByRole('checkbox', { name: /Assign and close/ }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(state.sets).toEqual([{ id: 'u-2', allow: ['inbox:update'], deny: [] }]);
  });

  it('offers no changes to someone who may only look', () => {
    state.permissions = ['team:read'];
    show(<TeamMemberPage />, '/app/team/u-2', '/app/team/:id');
    expect(screen.queryByRole('button', { name: 'Change for Ravi' })).toBeNull();
  });
});

describe('the Team screen', () => {
  it('offers the workspace’s own roles, and greys out what the viewer cannot hand out', async () => {
    const user = userEvent.setup();
    show(<TeamPage />, '/app/team', '/app/team');
    const select = screen.getByRole('combobox', { name: 'Role for ravi@co.test' });
    expect(select).toHaveValue(CUSTOM);
    // Owner holds billing:read, which this viewer does not.
    expect(within(select).getByRole('option', { name: 'Owner' })).toBeDisabled();
    expect(within(select).getByRole('option', { name: 'Editor' })).toBeEnabled();
    await user.selectOptions(select, 'EDITOR');
    expect(state.changed).toEqual([{ id: 'u-2', role: 'EDITOR' }]);
    expect(screen.getByRole('link', { name: 'Ravi Shah' })).toHaveAttribute('href', '/app/team/u-2');
    expect(screen.getByRole('link', { name: /Manage roles/ })).toHaveAttribute('href', '/app/team/roles');
  });

  it('shows the role by name to someone who may only look', () => {
    state.permissions = ['team:read'];
    show(<TeamPage />, '/app/team', '/app/team');
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.getAllByText('Support Lead').length).toBeGreaterThan(0);
  });
});

describe('the roles list and editor', () => {
  it('lists built-in and custom roles with who holds them', () => {
    show(<TeamRolesPage />, '/app/team/roles', '/app/team/roles');
    expect(screen.getByRole('heading', { name: 'Roles' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Support Lead' })).toHaveAttribute(
      'href',
      `/app/team/roles/${CUSTOM}`,
    );
    expect(screen.getByRole('link', { name: /Create role/ })).toHaveAttribute('href', '/app/team/roles/new');
  });

  it('builds a role from the catalogue, only from what the maker holds', async () => {
    const user = userEvent.setup();
    show(<TeamRoleEditor />, '/app/team/roles/new', '/app/team/roles/new');
    await user.type(screen.getByLabelText('Role name'), 'Inbox crew');
    expect(screen.getByRole('checkbox', { name: /View invoices/ })).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: /Read conversations/ }));
    await user.click(screen.getByRole('checkbox', { name: /Reply/ }));
    await user.click(screen.getByRole('button', { name: 'Create role' }));
    expect(state.created).toEqual([
      { name: 'Inbox crew', description: '', permissions: ['inbox:read', 'inbox:reply'] },
    ]);
  });
});

describe('a member’s page', () => {
  it('shows what they can do, and which role grants it', () => {
    show(<TeamMemberPage />, '/app/team/u-2', '/app/team/:id');
    expect(screen.getByRole('heading', { level: 1, name: 'Ravi Shah' })).toBeInTheDocument();
    const table = screen.getByRole('table', { name: 'Effective permissions' });
    expect(within(table).getByText('Read conversations').closest('tr')).toHaveTextContent('Support Lead');
    expect(
      within(within(table).getByText('Assign and close').closest('tr')).getByLabelText('Not allowed'),
    ).toBeInTheDocument();
    expect(screen.getByText(/2 of 2 permissions, from Support Lead/)).toBeInTheDocument();
  });
});
