import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { FeedbackProvider } from '@/components/ui/feedback.jsx';

import { a11yViolations } from './a11y.js';

// Phase 40.6: these screens hide what the viewer may not do; this file is
// about the screen itself, so the viewer here may do everything.
vi.mock('@/lib/permissions.js', async (original) => ({ ...(await original()), useCan: () => () => true }));

/**
 * Phase 39 — the Inbox.
 *
 * What matters: the folders count what they hold; each row says who it is,
 * what was said last, how much is unread and who has it; an open thread shows
 * who sent each message and whether it arrived; Intervene is the way to reply,
 * and the reply box says plainly when WhatsApp's window has closed.
 */

const calls = vi.hoisted(() => ({ intervened: 0, replies: [], updates: [], notes: [], read: [] }));
const state = vi.hoisted(() => ({ thread: null }));

vi.mock('@/lib/api/inbox.js', async (importOriginal) => {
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
    useInboxCounts: () => ({ data: { all: 120, new: 3, open: 101, resolved: 17, spam: 5, mine: 2, unassigned: 90 } }),
    useInboxList: () => ({ isLoading: false, isError: false, data: { items: LIST, nextCursor: null } }),
    useThread: (id) => ({ isError: false, data: id ? state.thread : undefined }),
    useNotes: () => ({ isLoading: false, data: [{ id: 'n1', body: 'Wants June, 4 adults', source: 'user', author: { name: 'Moksha' }, createdAt: '2026-11-17T08:00:00Z' }] }),
    useAssignees: () => ({ data: [{ id: 'u-1', name: 'Moksha' }, { id: 'u-2', name: 'Neha K' }] }),
    useMarkRead: () => mutation((id) => calls.read.push(id)),
    useIntervene: () =>
      mutation(() => {
        calls.intervened += 1;
      }),
    useRelease: () => mutation(() => {}),
    useSendReply: () => mutation((text) => calls.replies.push(text)),
    useUpdateConversation: () => mutation((patch) => calls.updates.push(patch)),
    useUpdateContact: () => mutation(() => {}),
    useAddNote: () => mutation((body) => calls.notes.push(body)),
    useMedia: () => ({ data: undefined }),
  };
});

const { InboxPage } = await import('@/pages/tenant/InboxPage.jsx');

const now = new Date();
const LIST = [
  {
    id: 'c-1',
    channel: 'WHATSAPP',
    name: 'Ankita Bansal',
    identifier: '919717647225',
    preview: 'June around 8th to 13th',
    lastMessageAt: now.toISOString(),
    unreadCount: 0,
    status: 'OPEN',
    isNew: false,
    pinned: true,
    isSpam: false,
    humanTakeover: false,
    tags: [],
    assignee: null,
    bot: null,
  },
  {
    id: 'c-2',
    channel: 'WHATSAPP',
    name: 'Abhineet Gupta',
    identifier: '919000000001',
    preview: 'Oman: if you have checked the above itinerary',
    lastMessageAt: now.toISOString(),
    unreadCount: 25,
    status: 'OPEN',
    isNew: true,
    pinned: false,
    isSpam: false,
    humanTakeover: false,
    tags: [],
    assignee: null,
    bot: { id: 'b-1', name: 'Oman', status: 'COMPLETED' },
  },
];

function threadOf(overrides = {}) {
  return {
    ...LIST[0],
    contact: { name: 'Ankita Bansal', phone: '919717647225', email: null, company: null, leadStatus: null, marketingOptIn: true, owner: null, fields: {} },
    startedAt: '2026-11-11T08:00:00Z',
    noteCount: 1,
    bot: null,
    serviceWindow: { open: true, closesAt: null },
    canReply: true,
    hasMore: false,
    messages: [
      { id: 'm1', direction: 'in', source: 'contact', content: 'Is Oman good for June travel', createdAt: '2026-11-11T09:02:00Z', payload: null, media: null },
      { id: 'm2', direction: 'out', source: 'agent', content: 'Best time to visit is from November to April', deliveryStatus: 'read', createdAt: '2026-11-11T09:05:00Z', payload: null, media: null },
      { id: 'm3', direction: 'event', source: 'system', content: 'Moksha took over the conversation', createdAt: '2026-11-11T09:06:00Z' },
      { id: 'm4', direction: 'out', source: 'human', authorName: 'Moksha', content: 'Which month are you planning for?', deliveryStatus: 'delivered', createdAt: '2026-11-11T12:15:00Z', payload: null, media: null },
    ],
    ...overrides,
  };
}

const at = (path) =>
  render(
    <FeedbackProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/app/inbox" element={<InboxPage />} />
        </Routes>
      </MemoryRouter>
    </FeedbackProvider>,
  );

beforeEach(() => {
  calls.intervened = 0;
  calls.replies = [];
  calls.updates = [];
  calls.notes = [];
  calls.read = [];
  state.thread = threadOf();
});

describe('the list', () => {
  it('counts each folder and shows who, what, how much is unread and who has it', async () => {
    const { container } = at('/app/inbox');

    const folders = screen.getByRole('navigation', { name: 'Inbox folders' });
    expect(within(folders).getByRole('button', { name: /All Chats\s*99\+/ })).toBeInTheDocument();
    expect(within(folders).getByRole('button', { name: /Spam\s*5/ })).toBeInTheDocument();

    expect(screen.getByText('Pinned')).toBeInTheDocument();
    const row = screen.getByRole('button', { name: /Abhineet Gupta/ });
    expect(within(row).getByText('Oman: if you have checked the above itinerary')).toBeInTheDocument();
    expect(within(row).getByLabelText('25 unread')).toHaveTextContent('25');
    expect(within(row).getByText('Oman')).toBeInTheDocument(); // the bot that last ran
    expect(within(row).getByText('New')).toBeInTheDocument();
    expect(within(screen.getByRole('button', { name: /Ankita Bansal/ })).getByText('Unassigned')).toBeInTheDocument();

    expect(await a11yViolations(container)).toEqual([]);
  });
});

describe('an open conversation', () => {
  it('shows the thread with who sent each message and whether it arrived, and the contact', async () => {
    const { container } = at('/app/inbox?c=c-1');

    const thread = screen.getByRole('region', { name: 'Conversation with Ankita Bansal' });
    expect(within(thread).getByText('Is Oman good for June travel')).toBeInTheDocument();
    expect(within(thread).getByLabelText('Sent by the AI agent')).toBeInTheDocument();
    expect(within(thread).getByLabelText('Read')).toBeInTheDocument();
    expect(within(thread).getByLabelText('Delivered')).toBeInTheDocument();
    expect(within(thread).getByText('Moksha took over the conversation')).toBeInTheDocument();
    expect(within(thread).getByText('11 NOV')).toBeInTheDocument();

    const contact = screen.getByRole('complementary', { name: 'Contact' });
    expect(within(contact).getByText('+91 97176 47225')).toBeInTheDocument();
    expect(within(contact).getByText('Yes')).toBeInTheDocument();

    expect(await a11yViolations(container)).toEqual([]);
  });

  it('replies only after Intervene', async () => {
    const user = userEvent.setup();
    const { rerender } = at('/app/inbox?c=c-1');

    expect(screen.queryByRole('textbox', { name: 'Reply' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Intervene' }));
    expect(calls.intervened).toBe(1);

    state.thread = threadOf({ humanTakeover: true });
    rerender(
      <FeedbackProvider>
        <MemoryRouter initialEntries={['/app/inbox?c=c-1']}>
          <Routes>
            <Route path="/app/inbox" element={<InboxPage />} />
          </Routes>
        </MemoryRouter>
      </FeedbackProvider>,
    );

    await user.type(screen.getByRole('textbox', { name: 'Reply' }), 'Sharing the itinerary now{Enter}');
    expect(calls.replies).toEqual(['Sharing the itinerary now']);
  });

  it('says plainly when WhatsApp’s 24-hour window has closed', () => {
    state.thread = threadOf({ humanTakeover: true, serviceWindow: { open: false, closesAt: null } });
    at('/app/inbox?c=c-1');

    expect(screen.getByRole('status')).toHaveTextContent(/24-hour window is closed/);
    expect(screen.getByRole('textbox', { name: 'Reply' })).toBeDisabled();
  });

  it('assigns from the header and keeps notes in the panel', async () => {
    const user = userEvent.setup();
    at('/app/inbox?c=c-1');

    await user.selectOptions(screen.getByLabelText('Assigned to'), 'u-2');
    expect(calls.updates).toEqual([{ assignedToId: 'u-2' }]);

    await user.click(screen.getByRole('tab', { name: /Notes/ }));
    expect(screen.getByText('Wants June, 4 adults')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Add a note'), 'Send Bali options too');
    await user.click(screen.getByRole('button', { name: 'Save note' }));
    expect(calls.notes).toEqual(['Send Bali options too']);
  });
});
