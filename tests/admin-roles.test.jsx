import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Phase 40.2 — Roles & Permissions and the role editor.
 *
 * The list shows built-in and custom roles; the editor builds a role from the
 * catalogue, opens built-in roles read-only, clones, and never offers to grant
 * a permission the signed-in person does not hold.
 */

const CUSTOM_ID = '22222222-2222-4222-8222-222222222222';
const state = vi.hoisted(() => ({ permissions: [], created: [], updated: [], deleted: [] }));

const catalogue = {
  resources: [
    {
      key: 'leads',
      label: 'Leads',
      description: 'Sales pipeline',
      actions: [
        { key: 'read', permission: 'leads:read', label: 'View leads', level: 'read' },
        { key: 'update', permission: 'leads:update', label: 'Edit leads', level: 'write' },
        { key: 'delete', permission: 'leads:delete', label: 'Delete leads', level: 'manage' },
      ],
    },
    {
      key: 'invoices',
      label: 'Invoices',
      description: 'Billing',
      actions: [
        { key: 'read', permission: 'invoices:read', label: 'View invoices', level: 'read' },
        { key: 'refund', permission: 'invoices:refund', label: 'Refund payments', level: 'manage' },
      ],
    },
  ],
};

const roles = {
  sales: {
    id: 'sales',
    name: 'Sales',
    description: 'Leads and contracts.',
    system: true,
    permissions: ['leads:read', 'leads:update'],
    memberCount: 1,
    members: [{ id: 'm1', name: 'Ravi Shah', email: 'ravi@co.test', status: 'ACTIVE' }],
  },
  [CUSTOM_ID]: {
    id: CUSTOM_ID,
    name: 'Lead reader',
    description: '',
    system: false,
    permissions: ['leads:read'],
    memberCount: 0,
    members: [],
  },
};

const ok = (data) => ({ data, isPending: false, isLoading: false, error: null, refetch: () => {} });
const mutation = (log, result) => () => ({
  mutateAsync: async (arg) => {
    state[log].push(arg);
    return result?.(arg);
  },
  isPending: false,
  error: null,
  reset: () => {},
});

vi.mock('@/lib/api/console.js', async (original) => ({
  ...(await original()),
  useRoleCatalogue: () => ok(catalogue),
  useAdminRoles: () => ok(Object.values(roles)),
  useAdminRole: (id) => (id ? ok(roles[id]) : { ...ok(undefined), isPending: false }),
  useCreateRole: mutation('created', (body) => ({ id: 'new-id', ...body })),
  useUpdateRole: mutation('updated'),
  useDeleteRole: mutation('deleted'),
}));

vi.mock('@/lib/auth-context.jsx', async (original) => ({
  ...(await original()),
  useAuth: () => ({ user: { id: 'me', permissions: state.permissions } }),
}));

const { FeedbackProvider } = await import('@/components/ui/feedback.jsx');
const { RolesPage } = await import('@/pages/admin/RolesPage.jsx');
const { RoleEditor } = await import('@/pages/admin/RoleEditor.jsx');

const show = (path) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <FeedbackProvider>
        <Routes>
          <Route path="/admin/roles" element={<RolesPage />} />
          <Route path="/admin/roles/new" element={<RoleEditor />} />
          <Route path="/admin/roles/:id" element={<RoleEditor />} />
        </Routes>
      </FeedbackProvider>
    </MemoryRouter>,
  );

const ALL = catalogue.resources.flatMap((r) => r.actions.map((a) => a.permission));

beforeEach(() => {
  Object.assign(state, {
    permissions: [...ALL, 'roles:read', 'roles:manage'],
    created: [],
    updated: [],
    deleted: [],
  });
});

describe('Roles & Permissions', () => {
  it('lists built-in and custom roles with their permission counts', () => {
    show('/admin/roles');
    expect(screen.getByRole('heading', { level: 1, name: 'Roles & Permissions' })).toBeInTheDocument();
    const sales = screen.getByRole('link', { name: 'Sales' }).closest('tr');
    expect(within(sales).getByText('Built-in')).toBeInTheDocument();
    expect(within(sales).getByText('/ 5')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Lead reader' }).closest('tr')).toHaveTextContent('Custom');
    expect(screen.getByRole('link', { name: 'Create role' })).toBeInTheDocument();
  });

  it('offers no create or clone to someone who may only look', () => {
    state.permissions = ['roles:read'];
    show('/admin/roles');
    expect(screen.queryByRole('link', { name: 'Create role' })).toBeNull();
    expect(screen.queryByRole('link', { name: /^Clone/ })).toBeNull();
  });
});

describe('the role editor', () => {
  it('builds a role from ticked permissions', async () => {
    const user = userEvent.setup();
    show('/admin/roles/new');
    await user.type(screen.getByLabelText('Role name'), 'Collections');
    await user.click(screen.getByRole('checkbox', { name: /View invoices/ }));
    await user.click(screen.getByRole('checkbox', { name: /Refund payments/ }));
    await user.click(screen.getByRole('button', { name: 'Create role' }));
    expect(state.created).toEqual([
      { name: 'Collections', description: '', permissions: ['invoices:read', 'invoices:refund'] },
    ]);
  });

  it('selects a whole screen at once', async () => {
    const user = userEvent.setup();
    show('/admin/roles/new');
    await user.click(screen.getByRole('button', { name: 'Select every permission for Leads' }));
    for (const name of [/View leads/, /Edit leads/, /Delete leads/]) {
      expect(screen.getByRole('checkbox', { name })).toBeChecked();
    }
    expect(screen.getByRole('checkbox', { name: /View invoices/ })).not.toBeChecked();
  });

  it('never offers a permission the signed-in person does not hold', async () => {
    const user = userEvent.setup();
    state.permissions = ['leads:read', 'invoices:read', 'roles:read', 'roles:manage'];
    show('/admin/roles/new');
    expect(screen.getByRole('checkbox', { name: /Refund payments/ })).toBeDisabled();
    // "all" in the Manage column adds only what they hold — here, nothing.
    await user.click(screen.getByRole('button', { name: 'Select every permission for Invoices' }));
    expect(screen.getByRole('checkbox', { name: /View invoices/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /Refund payments/ })).not.toBeChecked();
  });

  it('opens a built-in role read-only, with who holds it, and offers a clone', () => {
    show('/admin/roles/sales');
    expect(screen.getByRole('heading', { level: 1, name: 'Sales' })).toBeInTheDocument();
    expect(screen.getByLabelText('Role name')).toBeDisabled();
    for (const box of screen.getAllByRole('checkbox')) expect(box).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Save role' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
    expect(screen.getByText('Ravi Shah')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Clone' })).toHaveAttribute(
      'href',
      '/admin/roles/new?from=sales',
    );
  });

  it('starts a clone from the source role', async () => {
    const user = userEvent.setup();
    show('/admin/roles/new?from=sales');
    expect(screen.getByLabelText('Role name')).toHaveValue('Sales (copy)');
    expect(screen.getByRole('checkbox', { name: /Edit leads/ })).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Create role' }));
    expect(state.created[0]).toMatchObject({
      name: 'Sales (copy)',
      permissions: ['leads:read', 'leads:update'],
    });
  });

  it('saves edits to a custom role, and deletes it after confirming', async () => {
    const user = userEvent.setup();
    show(`/admin/roles/${CUSTOM_ID}`);
    expect(screen.getByRole('button', { name: 'Save role' })).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: /Edit leads/ }));
    await user.click(screen.getByRole('button', { name: 'Save role' }));
    expect(state.updated).toEqual([
      { id: CUSTOM_ID, name: 'Lead reader', description: '', permissions: ['leads:read', 'leads:update'] },
    ]);

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete role' }));
    expect(state.deleted).toEqual([CUSTOM_ID]);
  });
});
