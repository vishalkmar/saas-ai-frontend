import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { a11yViolations } from './a11y.js';

/**
 * Phase 36 — Staff & Roles, Security & Audit Log, and System Settings, which
 * were placeholders until this phase. The API rules are tested in the backend
 * (admin-console.test.js); these check what each screen offers, what it asks
 * before doing something that cannot be taken back, and that a role without
 * access is told so instead of shown an error to retry.
 */

const calls = vi.hoisted(() => ({ updates: [], invites: [], runs: [], audit: [] }));
const state = vi.hoisted(() => ({ forbidden: false, today: null }));

const forbiddenError = Object.assign(new Error('Your role does not allow this action.'), { status: 403 });
const query = (data) => () =>
  state.forbidden
    ? { data: undefined, isLoading: false, error: forbiddenError, refetch: () => {} }
    : { data, isLoading: false, error: null, refetch: () => {} };
const mutation = (log) => () => ({
  mutateAsync: async (arg) => {
    log.push(arg);
    return { data: { job: arg?.name, status: 'ok', durationMs: 12 } };
  },
  isPending: false,
  isError: false,
  reset: () => {},
});

vi.mock('@/lib/api/console.js', async (original) => ({
  ...(await original()),
  useStaff: query([
    {
      id: 'me',
      email: 'root@co.test',
      firstName: 'Asha',
      lastName: 'Root',
      role: 'SUPER_ADMIN',
      status: 'ACTIVE',
      lastLoginAt: '2026-11-16T09:00:00Z',
    },
    {
      id: 's-2',
      email: 'neha@co.test',
      firstName: 'Neha',
      lastName: 'Kulkarni',
      role: 'SUPPORT_AGENT',
      status: 'ACTIVE',
      lastLoginAt: null,
    },
    {
      id: 's-3',
      email: 'ravi@co.test',
      firstName: 'Ravi',
      lastName: 'Shah',
      role: 'SALES',
      status: 'INVITED',
      lastLoginAt: null,
    },
  ]),
  useInviteStaff: () => mutation(calls.invites)(),
  useUpdateStaff: () => mutation(calls.updates)(),
  useResendStaffInvite: () => mutation([])(),
  useAuditLog: (filters) => {
    calls.audit.push(filters);
    return state.forbidden
      ? { data: undefined, isLoading: false, error: forbiddenError, refetch: () => {} }
      : {
          data: {
            pages: [
              {
                data: [
                  {
                    id: 'a-1',
                    createdAt: '2026-11-16T10:00:00Z',
                    action: 'staff.role_changed',
                    actorType: 'ADMIN_STAFF',
                    actorEmail: 'root@co.test',
                    entityType: 'AdminStaff',
                    entityId: 's-2',
                    tenant: null,
                    before: { role: 'SALES' },
                    after: { role: 'SUPPORT_AGENT' },
                    ipAddress: '203.0.113.9',
                    requestId: 'req-1',
                  },
                ],
              },
            ],
          },
          isLoading: false,
          error: null,
          hasNextPage: true,
          fetchNextPage: () => {},
          refetch: () => {},
        };
  },
  useSystemOverview: query({
    release: '2154cf60d86b488ea8',
    environment: 'staging',
    nodeVersion: 'v20.11.0',
    uptimeSeconds: 93_600,
    database: { status: 'ok', latencyMs: 4.2 },
    scheduler: { enabled: true, timezone: 'Asia/Kolkata', jobs: 2, failingJobs: [] },
    providers: [
      { key: 'email', label: 'Email (Brevo)', configured: true },
      {
        key: 'paymentWebhooks',
        label: 'Payment webhooks',
        configured: false,
        note: 'Payment webhooks are refused until the secret is set.',
      },
    ],
    counts: { activeStaff: 3, tenants: 12 },
  }),
  useJobs: query({
    jobs: [
      {
        name: 'billing:recurring',
        schedule: '0 2 * * *',
        description: 'Raises renewal invoices.',
        supportsDryRun: true,
        lastRun: null,
      },
      {
        name: 'support:sla',
        schedule: '*/5 * * * *',
        description: 'Flags SLA breaches.',
        supportsDryRun: false,
        lastRun: { status: 'ok', ranAt: '2026-11-16T10:00:00Z' },
      },
    ],
  }),
  useRunJob: () => mutation(calls.runs)(),
  useAdminToday: () => ({ data: state.today, isLoading: false, error: null, refetch: () => {} }),
}));

vi.mock('@/lib/auth-context.jsx', async (original) => ({
  ...(await original()),
  useAuth: () => ({ user: { id: 'me', role: 'SUPER_ADMIN' } }),
}));

const { FeedbackProvider } = await import('@/components/ui/feedback.jsx');
const { StaffPage } = await import('@/pages/admin/StaffPage.jsx');
const { AuditLogPage } = await import('@/pages/admin/AuditLogPage.jsx');
const { SystemSettingsPage } = await import('@/pages/admin/SystemSettingsPage.jsx');
const { AdminOverview } = await import('@/pages/admin/AdminOverview.jsx');

const show = (ui) =>
  render(
    <MemoryRouter>
      <FeedbackProvider>{ui}</FeedbackProvider>
    </MemoryRouter>,
  );

beforeEach(() => {
  Object.assign(calls, { updates: [], invites: [], runs: [], audit: [] });
  state.forbidden = false;
});

const rowOf = (name) => screen.getByRole('cell', { name: new RegExp(`^${name}`) }).closest('tr');

describe('Staff & Roles', () => {
  it('offers nothing on your own row, and the right action on each other one', async () => {
    const { container } = show(<StaffPage />);
    expect(within(rowOf('Asha Root')).queryByRole('button')).toBeNull();
    expect(within(rowOf('Asha Root')).queryByRole('combobox')).toBeNull();
    expect(within(rowOf('Neha Kulkarni')).getByRole('button', { name: 'Disable' })).toBeInTheDocument();
    expect(within(rowOf('Ravi Shah')).getByRole('button', { name: 'Resend invite' })).toBeInTheDocument();
    expect(await a11yViolations(container)).toEqual([]);
  });

  it('disables somebody only after saying they are signed out everywhere', async () => {
    const user = userEvent.setup();
    show(<StaffPage />);
    await user.click(within(rowOf('Neha Kulkarni')).getByRole('button', { name: 'Disable' }));
    const dialog = screen.getByRole('dialog', { name: 'Disable Neha Kulkarni?' });
    expect(dialog).toHaveAccessibleDescription(/signed out everywhere/);
    await user.click(within(dialog).getByRole('button', { name: 'Disable' }));
    expect(calls.updates).toEqual([{ id: 's-2', status: 'DISABLED' }]);
  });

  it('changes a role after confirming, and says what the role can do', async () => {
    const user = userEvent.setup();
    show(<StaffPage />);
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Role for Neha Kulkarni' }),
      'FINANCE_ADMIN',
    );
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAccessibleDescription(/invoices, payments and revenue/i);
    await user.click(within(dialog).getByRole('button', { name: 'Change role' }));
    expect(calls.updates).toEqual([{ id: 's-2', role: 'FINANCE_ADMIN' }]);
  });

  it('invites with what was typed', async () => {
    const user = userEvent.setup();
    show(<StaffPage />);
    await user.click(screen.getByRole('button', { name: 'Invite staff' }));
    const dialog = screen.getByRole('dialog', { name: 'Invite a member of staff' });
    await user.type(within(dialog).getByLabelText('First name'), 'Dev');
    await user.type(within(dialog).getByLabelText('Last name'), 'Rao');
    await user.type(within(dialog).getByLabelText('Work email'), 'dev@co.test');
    await user.selectOptions(within(dialog).getByLabelText('Role'), 'SALES');
    await user.click(within(dialog).getByRole('button', { name: 'Send invitation' }));
    expect(calls.invites).toEqual([
      { email: 'dev@co.test', firstName: 'Dev', lastName: 'Rao', role: 'SALES' },
    ]);
  });

  it('tells a role without access that this is for Super Admins, with nothing to retry', () => {
    state.forbidden = true;
    show(<StaffPage />);
    expect(screen.getByText('This is for Super Admins')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Invite staff' })).toBeNull();
  });
});

describe('Security & Audit Log', () => {
  it('lists entries, shows before and after, and filters by area and person', async () => {
    const user = userEvent.setup();
    const { container } = show(<AuditLogPage />);
    expect(screen.getByText('staff.role_changed')).toBeInTheDocument();
    expect(await a11yViolations(container)).toEqual([]);

    await user.click(screen.getByRole('button', { name: 'Details of staff.role_changed' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/"role": "SALES"/)).toBeInTheDocument();
    expect(within(dialog).getByText(/"role": "SUPPORT_AGENT"/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Done' }));

    await user.selectOptions(screen.getByLabelText('Area'), 'staff.');
    await user.type(screen.getByLabelText('Who'), 'root@');
    await user.click(screen.getByRole('button', { name: 'Apply' }));
    expect(calls.audit.at(-1)).toEqual({ action: 'staff.', actor: 'root@' });
    expect(screen.getByRole('button', { name: 'Load older' })).toBeInTheDocument();
  });
});

describe('System Settings', () => {
  it('shows what is configured, and never offers to edit a secret', async () => {
    const { container } = show(<SystemSettingsPage />);
    expect(
      within(screen.getByText('Payment webhooks').closest('li')).getByText('Not configured'),
    ).toBeInTheDocument();
    expect(
      within(screen.getByText('Email (Brevo)').closest('li')).getByText('Configured'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(await a11yViolations(container)).toEqual([]);
  });

  it('previews a job without asking, and runs one for real only after a warning', async () => {
    const user = userEvent.setup();
    show(<SystemSettingsPage />);

    await user.click(within(rowOf('billing:recurring')).getByRole('button', { name: 'Preview' }));
    expect(calls.runs).toEqual([{ name: 'billing:recurring', dryRun: true }]);
    expect(await screen.findByText(/nothing was changed/)).toBeInTheDocument();

    // No preview for a job without one.
    expect(within(rowOf('support:sla')).queryByRole('button', { name: 'Preview' })).toBeNull();

    await user.click(within(rowOf('billing:recurring')).getByRole('button', { name: 'Run now' }));
    const dialog = screen.getByRole('dialog', { name: 'Run billing:recurring now?' });
    expect(dialog).toHaveAccessibleDescription(/runs for real/);
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(calls.runs).toHaveLength(1);

    await user.click(within(rowOf('billing:recurring')).getByRole('button', { name: 'Run now' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Run for real' }));
    expect(calls.runs.at(-1)).toEqual({ name: 'billing:recurring', dryRun: false });
  });
});

describe('the console home', () => {
  it('lists what needs a person, urgent first in colour, each linking to where it is done', async () => {
    state.today = {
      urgent: 2,
      sections: [
        {
          key: 'support',
          items: [
            { key: 'tickets.breached', count: 3, urgent: true },
            { key: 'tickets.unassigned', count: 1 },
            { key: 'tickets.mine', count: 0 },
          ],
        },
        {
          key: 'finance',
          items: [{ key: 'invoices.overdue', count: 2, amountMinor: 590_000, urgent: true }],
        },
      ],
    };
    const { container } = show(<AdminOverview />);

    expect(screen.getByRole('heading', { level: 1, name: 'Overview' })).toBeInTheDocument();
    expect(screen.getByText('2 things need action')).toBeInTheDocument();

    const breached = screen.getByRole('link', { name: /Tickets past their SLA/ });
    expect(breached).toHaveAttribute('href', '/admin/tickets');
    expect(within(breached).getByText('Needs action')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Overdue invoices/ })).toHaveTextContent(/5,900/);
    expect(screen.getByRole('region', { name: 'Money' })).toBeInTheDocument();
    expect(await a11yViolations(container)).toEqual([]);
  });

  it('says so when nothing needs anybody, instead of a wall of zeros', () => {
    state.today = {
      urgent: 0,
      sections: [{ key: 'support', items: [{ key: 'tickets.breached', count: 0 }] }],
    };
    show(<AdminOverview />);
    expect(screen.getByText('Nothing needs you right now')).toBeInTheDocument();
  });
});
