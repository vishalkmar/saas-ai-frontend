import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { a11yViolations } from './a11y.js';

/**
 * Phase 31 — the customer's support screens (31.05) and the staff queue and
 * ticket view (31.04).
 *
 * The things that matter: a customer sees when to expect an answer and can
 * reply or close; staff see the queue in SLA order with breaches marked, and
 * an internal note is unmistakably internal before it is sent and after.
 */

const calls = vi.hoisted(() => ({ raised: [], replied: [], closed: 0, staffReplies: [], updates: [] }));
const state = vi.hoisted(() => ({ mine: [], ticket: null, queue: null, staffTicket: null }));

// Phase 40.4: the staff screens hide what the person may not do; these tests act as somebody who may.
vi.mock('@/lib/permissions.js', async (importOriginal) => ({
  ...(await importOriginal()),
  useCan: () => () => true,
}));

vi.mock('@/lib/api/support.js', async (importOriginal) => {
  const actual = await importOriginal();
  const mutation = (fn) => ({
    mutate: (arg, options) => {
      fn(arg);
      options?.onSuccess?.();
    },
    isPending: false,
    isError: false,
  });
  return {
    ...actual,
    useMyTickets: () => ({ isLoading: false, isError: false, data: state.mine }),
    useMyTicket: () => ({ isLoading: false, isError: false, data: state.ticket }),
    useRaiseTicket: () => mutation((body) => calls.raised.push(body)),
    useReplyToTicket: () => mutation((body) => calls.replied.push(body)),
    useCloseTicket: () =>
      mutation(() => {
        calls.closed += 1;
      }),
    useTicketQueue: () => ({ isLoading: false, isError: false, data: state.queue }),
    useStaffTicket: () => ({ isLoading: false, isError: false, data: state.staffTicket }),
    useAssignees: () => ({ data: [{ id: 'staff-1', name: 'Neha Kulkarni' }] }),
    useStaffReply: () => mutation((body) => calls.staffReplies.push(body)),
    useUpdateTicket: () => mutation((patch) => calls.updates.push(patch)),
  };
});

const { SupportPage } = await import('@/pages/tenant/SupportPage.jsx');
const { TicketPage } = await import('@/pages/tenant/TicketPage.jsx');
const { TicketQueue } = await import('@/pages/admin/TicketQueue.jsx');
const { TicketDetail } = await import('@/pages/admin/TicketDetail.jsx');

const OPEN = {
  id: 't-1',
  number: 'TCK-0042',
  subject: 'Widget not loading',
  priority: 'HIGH',
  status: 'OPEN',
  statusLabel: 'Open',
  slaTier: 'standard',
  replies: 0,
  firstResponseAt: null,
  sla: {
    state: 'on_track',
    firstResponseDueAt: '2026-11-16T17:00:00Z',
    resolutionDueAt: '2026-11-19T09:00:00Z',
  },
  createdAt: '2026-11-16T09:00:00Z',
  updatedAt: '2026-11-16T09:00:00Z',
};

const at = (path, element, route) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={route ?? path} element={element} />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  Object.assign(calls, { raised: [], replied: [], closed: 0, staffReplies: [], updates: [] });
  state.mine = [
    OPEN,
    {
      ...OPEN,
      id: 't-2',
      number: 'TCK-0043',
      subject: 'Invoice question',
      status: 'WAITING_ON_CUSTOMER',
      statusLabel: 'Waiting on you',
      priority: 'NORMAL',
    },
  ];
  state.ticket = {
    ...OPEN,
    description: 'The bubble never appears on checkout.',
    raisedBy: 'Meera Nair',
    messages: [
      {
        id: 'm-1',
        body: 'Looking into it.',
        fromSupport: true,
        author: 'Neha (Support)',
        createdAt: '2026-11-16T10:00:00Z',
      },
    ],
  };
  state.queue = {
    data: [
      {
        ...OPEN,
        tenant: { id: 'ten-1', name: 'Acme Retail' },
        assignedTo: null,
        sla: { state: 'breached', dueAt: '2026-11-16T08:00:00Z', phase: 'first_response' },
      },
      {
        ...OPEN,
        id: 't-3',
        subject: 'Question about tokens',
        priority: 'LOW',
        tenant: { id: 'ten-2', name: 'Beta Co' },
        assignedTo: { id: 'staff-1', name: 'Neha Kulkarni' },
        sla: { state: 'on_track', dueAt: '2026-11-18T09:00:00Z' },
      },
    ],
    summary: { byStatus: { OPEN: 2, IN_PROGRESS: 1 }, breached: 1 },
  };
  state.staffTicket = {
    ...OPEN,
    description: 'The bubble never appears on checkout.',
    tenant: { id: 'ten-1', name: 'Acme Retail' },
    raisedBy: { name: 'Meera Nair', email: 'meera@acme.test' },
    assignedTo: null,
    targets: { firstResponseHours: 8, resolutionHours: 72 },
    sla: { state: 'at_risk', dueAt: '2026-11-16T17:00:00Z', phase: 'first_response' },
    messages: [
      {
        id: 'n-1',
        body: 'Customer is on the old build.',
        internal: true,
        author: 'Neha Kulkarni',
        createdAt: '2026-11-16T10:00:00Z',
      },
    ],
  };
});

describe('the customer’s support screens', () => {
  it('lists tickets with when to expect an answer', () => {
    at('/app/support', <SupportPage />);
    const list = screen.getByRole('region', { name: 'Your tickets' });
    expect(within(list).getByText(/First response by/)).toBeInTheDocument();
    expect(within(list).getByText(/Waiting for your reply/)).toBeInTheDocument();
  });

  it('raises a ticket with what was chosen', async () => {
    const user = userEvent.setup();
    at('/app/support', <SupportPage />);

    await user.click(screen.getByRole('button', { name: 'New ticket' }));
    await user.type(screen.getByLabelText('Subject'), 'Agent answers in the wrong language');
    await user.type(
      screen.getByLabelText('What is happening?'),
      'Customers write in Hindi and get English back.',
    );
    await user.selectOptions(screen.getByLabelText('Priority'), 'HIGH');
    await user.selectOptions(screen.getByLabelText('Area'), 'technical');
    await user.click(screen.getByRole('button', { name: 'Raise ticket' }));

    expect(calls.raised).toEqual([
      {
        subject: 'Agent answers in the wrong language',
        description: 'Customers write in Hindi and get English back.',
        priority: 'HIGH',
        category: 'technical',
      },
    ]);
  });

  it('shows the thread, and lets the customer reply or close', async () => {
    const user = userEvent.setup();
    at('/app/support/t-1', <TicketPage />, '/app/support/:id');

    const thread = screen.getByRole('list', { name: 'Conversation' });
    expect(within(thread).getByText('The bubble never appears on checkout.')).toBeInTheDocument();
    expect(within(thread).getByText('Neha (Support)')).toBeInTheDocument();

    await user.type(screen.getByRole('textbox', { name: 'Reply' }), 'Still happening on Safari.');
    await user.click(screen.getByRole('button', { name: 'Send reply' }));
    expect(calls.replied).toEqual(['Still happening on Safari.']);

    await user.click(screen.getByRole('button', { name: /close the ticket/ }));
    expect(calls.closed).toBe(1);
  });

  it('offers no reply box on a closed ticket', () => {
    state.ticket = { ...state.ticket, status: 'CLOSED', statusLabel: 'Closed' };
    at('/app/support/t-1', <TicketPage />, '/app/support/:id');
    expect(screen.queryByRole('form', { name: 'Reply' })).not.toBeInTheDocument();
    expect(screen.getByText(/raise a new ticket and mention TCK-0042/)).toBeInTheDocument();
  });
});

describe('the staff queue and ticket', () => {
  it('shows the queue with breaches marked and the counts', () => {
    at('/admin/tickets', <TicketQueue />);
    expect(screen.getByText('SLA breached', { selector: 'span' })).toBeInTheDocument();
    expect(within(screen.getByRole('table')).getByText('Unassigned')).toBeInTheDocument();
    expect(screen.getAllByText('Neha Kulkarni').length).toBeGreaterThan(0);
  });

  it('marks an internal note as internal, and says which kind of reply is about to go', async () => {
    const user = userEvent.setup();
    at('/admin/tickets/t-1', <TicketDetail />, '/admin/tickets/:id');

    expect(screen.getByText(/internal note, not visible to the customer/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send to customer' })).toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: 'Internal note' }));
    await user.type(screen.getByLabelText('Message'), 'Checked the logs.');
    await user.click(screen.getByRole('button', { name: 'Add internal note' }));
    expect(calls.staffReplies).toEqual([{ body: 'Checked the logs.', internal: true }]);
  });

  it('replies and moves the status in one step', async () => {
    const user = userEvent.setup();
    at('/admin/tickets/t-1', <TicketDetail />, '/admin/tickets/:id');

    await user.type(screen.getByLabelText('Message'), 'Which browser?');
    await user.selectOptions(screen.getByLabelText('Then set status'), 'WAITING_ON_CUSTOMER');
    await user.click(screen.getByRole('button', { name: 'Send to customer' }));
    expect(calls.staffReplies).toEqual([
      { body: 'Which browser?', internal: false, status: 'WAITING_ON_CUSTOMER' },
    ]);
  });

  it('assigns and re-prioritises from the sidebar', async () => {
    const user = userEvent.setup();
    at('/admin/tickets/t-1', <TicketDetail />, '/admin/tickets/:id');

    await user.selectOptions(screen.getByLabelText('Owner'), 'staff-1');
    await user.selectOptions(screen.getByLabelText('Priority'), 'URGENT');
    expect(calls.updates).toEqual([{ assignedToId: 'staff-1' }, { priority: 'URGENT' }]);
  });
});

describe('accessibility (Phase 34)', () => {
  it.each([
    ['the customer’s ticket list', () => at('/app/support', <SupportPage />)],
    ['a customer’s ticket', () => at('/app/support/t-1', <TicketPage />, '/app/support/:id')],
    ['the staff queue', () => at('/admin/tickets', <TicketQueue />)],
    ['a staff ticket', () => at('/admin/tickets/t-1', <TicketDetail />, '/admin/tickets/:id')],
  ])('%s has no axe violations as rendered with data', async (_, renderScreen) => {
    const { container } = renderScreen();
    expect(await a11yViolations(container)).toEqual([]);
  });
});
