import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Phase 40.4 — several roles per person and "what can they do", two-step
 * sign-in set-up, and the second step of an admin sign-in.
 */

const CUSTOM = '33333333-3333-4333-8333-333333333333';
const state = vi.hoisted(() => ({
  permissions: [],
  updates: [],
  posts: [],
  replies: {},
  loginReply: null,
  verified: [],
}));

const member = {
  id: 's-9',
  firstName: 'Neha',
  lastName: 'Kulkarni',
  email: 'neha@co.test',
  loginId: 'neha.k',
  role: 'SALES',
  status: 'ACTIVE',
  lastLoginAt: null,
  locked: false,
  twoFactorEnabled: false,
  mustChangePassword: false,
  roles: [
    { id: 'sales', name: 'Sales', system: true },
    { id: CUSTOM, name: 'Billing viewer', system: false },
  ],
  access: {
    roles: [
      { id: 'sales', name: 'Sales', system: true, permissionCount: 2 },
      { id: CUSTOM, name: 'Billing viewer', system: false, permissionCount: 1 },
    ],
    permissions: [
      { permission: 'invoices:read', via: ['Sales', 'Billing viewer'] },
      { permission: 'leads:read', via: ['Sales'] },
    ],
    resources: [
      {
        key: 'leads',
        label: 'Leads',
        actions: [
          { permission: 'leads:read', label: 'View leads', level: 'read', via: ['Sales'] },
          { permission: 'leads:delete', label: 'Delete leads', level: 'manage', via: [] },
        ],
      },
      {
        key: 'invoices',
        label: 'Invoices',
        actions: [
          {
            permission: 'invoices:read',
            label: 'View invoices',
            level: 'read',
            via: ['Sales', 'Billing viewer'],
          },
        ],
      },
    ],
  },
};

vi.mock('@/lib/api/console.js', async (original) => ({
  ...(await original()),
  useStaffMember: () => ({ data: member, isLoading: false, error: null, refetch: () => {} }),
  useAdminRoles: () => ({
    data: [
      { id: 'sales', name: 'Sales', system: true, permissions: [] },
      {
        id: CUSTOM,
        name: 'Billing viewer',
        description: 'Reads invoices.',
        system: false,
        permissions: ['x'],
      },
    ],
  }),
  useUpdateStaff: () => ({
    mutateAsync: async (body) => state.updates.push(body),
    isPending: false,
  }),
}));

vi.mock('@/lib/auth-context.jsx', async (original) => ({
  ...(await original()),
  useAuth: () => ({
    user: { id: 'me', email: 'me@co.test', loginId: 'me', permissions: state.permissions },
    status: 'anonymous',
    realm: null,
    loginAdmin: async () => state.loginReply,
    verifyAdminTwoFactor: async (body) => state.verified.push(body),
  }),
}));

vi.mock('@/lib/api-client.js', async (original) => ({
  ...(await original()),
  api: {
    get: async (path) => ({ data: state.replies[`GET ${path}`] }),
    post: async (path, body) => {
      state.posts.push({ path, body });
      return { data: state.replies[`POST ${path}`] };
    },
  },
}));

const { FeedbackProvider } = await import('@/components/ui/feedback.jsx');
const { StaffDetail } = await import('@/pages/admin/StaffDetail.jsx');
const { AccountSecurityPage } = await import('@/pages/admin/AccountSecurityPage.jsx');
const { LoginPage } = await import('@/pages/auth/LoginPage.jsx');

function show(ui, path = '/admin/staff/s-9', pattern = '/admin/staff/:id') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <FeedbackProvider>
          <Routes>
            <Route path={pattern} element={ui} />
            <Route path="/admin" element={<h1>Console home</h1>} />
          </Routes>
        </FeedbackProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  Object.assign(state, {
    permissions: ['staff:read', 'staff:update', 'roles:read'],
    updates: [],
    posts: [],
    replies: {},
    loginReply: null,
    verified: [],
  });
});

describe('a person’s page', () => {
  it('shows what they can do, and which roles grant it', () => {
    show(<StaffDetail />);
    expect(screen.getByRole('heading', { level: 1, name: 'Neha Kulkarni' })).toBeInTheDocument();
    const table = screen.getByRole('table', { name: 'Effective permissions' });
    const invoices = within(table).getByText('View invoices').closest('tr');
    expect(invoices).toHaveTextContent('Sales, Billing viewer');
    const del = within(table).getByText('Delete leads').closest('tr');
    expect(within(del).getByLabelText('Not allowed')).toBeInTheDocument();
    expect(screen.getByText(/2 of 3 permissions, from Sales \+ Billing viewer/)).toBeInTheDocument();
  });

  it('gives several roles at once', async () => {
    const user = userEvent.setup();
    show(<StaffDetail />);
    expect(screen.getByRole('checkbox', { name: /^Sales/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /^Billing viewer/ })).toBeChecked();
    await user.click(screen.getByRole('checkbox', { name: /^Finance admin/ }));
    await user.click(screen.getByRole('button', { name: 'Save roles' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Change roles' }));
    expect(state.updates).toEqual([{ id: 's-9', roles: ['sales', CUSTOM, 'finance_admin'] }]);
  });

  it('never combines Super Admin with anything', async () => {
    const user = userEvent.setup();
    show(<StaffDetail />);
    await user.click(screen.getByRole('checkbox', { name: /^Super admin/ }));
    expect(screen.getByRole('checkbox', { name: /^Super admin/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /^Sales/ })).not.toBeChecked();
    await user.click(screen.getByRole('checkbox', { name: /^Sales/ }));
    expect(screen.getByRole('checkbox', { name: /^Super admin/ })).not.toBeChecked();
  });

  it('shows roles without checkboxes to someone who may only look', () => {
    state.permissions = ['staff:read'];
    show(<StaffDetail />);
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Sign-in and sessions' })).toBeNull();
    expect(screen.getAllByText('Billing viewer').length).toBeGreaterThan(0);
  });
});

describe('two-step sign-in set-up', () => {
  it('asks for the password, shows the code to scan, and hands out recovery codes once', async () => {
    const user = userEvent.setup();
    state.replies = {
      'GET /auth/2fa': { enabled: false, enabledAt: null, recoveryCodesLeft: 0 },
      'POST /auth/2fa/setup': {
        secret: 'ABCDEFGHIJKLMNOP',
        otpauthUrl: 'otpauth://totp/x',
        qrSvg: '<svg xmlns="http://www.w3.org/2000/svg"></svg>',
      },
      'POST /auth/2fa/enable': { enabled: true, recoveryCodes: ['aaaaa-bbbbb', 'ccccc-ddddd'] },
    };
    show(<AccountSecurityPage />, '/admin/account', '/admin/account');
    await user.click(await screen.findByRole('button', { name: 'Set up two-step sign-in' }));
    await user.type(screen.getByLabelText('Your password'), 'my-password');
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    expect(
      await screen.findByRole('img', { name: 'QR code for your authenticator app' }),
    ).toBeInTheDocument();
    expect(screen.getByText('ABCD EFGH IJKL MNOP')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Code from the app'), '123456');
    await user.click(screen.getByRole('button', { name: 'Turn on' }));

    const codes = await screen.findByRole('list', { name: 'Recovery codes' });
    expect(
      within(codes)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['aaaaa-bbbbb', 'ccccc-ddddd']);
    expect(state.posts).toEqual([
      { path: '/auth/2fa/setup', body: { password: 'my-password' } },
      { path: '/auth/2fa/enable', body: { code: '123456' } },
    ]);
  });
});

describe('admin sign-in with two-step on', () => {
  it('asks for the code after the password, and sends both', async () => {
    const user = userEvent.setup();
    state.loginReply = { requiresTwoFactor: true, challenge: 'challenge-token' };
    show(<LoginPage realm="ADMIN_STAFF" />, '/admin/login', '/admin/login');
    await user.type(screen.getByLabelText('Login ID or email'), 'neha.k');
    await user.type(screen.getByLabelText('Password'), 'a-password');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    await user.type(await screen.findByLabelText('Code'), '654321');
    await user.click(screen.getByRole('button', { name: 'Verify' }));
    expect(state.verified).toEqual([{ challenge: 'challenge-token', code: '654321' }]);
  });
});
