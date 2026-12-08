import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Phase 40.6: these screens hide what the viewer may not do; this file is
// about the screen itself, so the viewer here may do everything.
vi.mock('@/lib/permissions.js', async (original) => ({ ...(await original()), useCan: () => () => true }));

/**
 * The email channel setup and its review queue (module 23.06).
 *
 * Two things here matter more than the rest:
 *
 * 1. **A blank password means "leave it alone".** The server never returns one,
 *    so a form that sent an empty string would break a working mailbox with
 *    something the customer cannot retype.
 * 2. **Auto-send is presented as the decision it is.** Turning it on lets the
 *    agent answer a company's customers in their name with nobody reading it
 *    first — so the consequence is written next to the switch, and the switch
 *    sits under the drafts it would stop producing.
 */

const calls = vi.hoisted(() => ({ connected: [], settings: [], sent: [], polled: 0, checked: [] }));
const state = vi.hoisted(() => ({ status: {}, drafts: [], connectError: null, sendError: null }));

vi.mock('@/lib/api/integrations.js', () => ({
  integrationKeys: { all: ['integrations'] },
  useEmailStatus: () => ({ isLoading: false, data: state.status }),
  useEmailDrafts: () => ({ isLoading: false, data: state.drafts }),
  useConnectIntegration: () => ({
    mutate: (body, options) => {
      calls.connected.push(body);
      if (!state.connectError) options?.onSuccess?.();
    },
    isPending: false,
    error: state.connectError,
  }),
  useCheckIntegration: () => ({ mutate: (id) => calls.checked.push(id), isPending: false }),
  useDisconnectIntegration: () => ({ mutate: vi.fn(), isPending: false }),
  useEmailSettings: () => ({ mutate: (body) => calls.settings.push(body), isPending: false }),
  useSendDraft: () => ({
    mutate: (body) => calls.sent.push(body),
    isPending: false,
    isSuccess: false,
    isError: Boolean(state.sendError),
    error: state.sendError,
  }),
  usePollMailbox: () => ({
    mutate: () => {
      calls.polled += 1;
    },
    isPending: false,
  }),
}));

const { EmailChannelCard } = await import('@/components/EmailChannelCard.jsx');

const AGENTS = [{ id: 'agent-1', name: 'Support' }];

const CONNECTED = {
  id: 'int-2',
  type: 'EMAIL',
  status: 'CONNECTED',
  agent: { id: 'agent-1', name: 'Support' },
  // As the server reports it: readable fields are readable, secrets are "set".
  credentials: {
    imapHost: 'imap.example.com',
    imapPort: '993',
    imapUser: 'support@northwind.example',
    imapPassword: '••••••••',
    smtpHost: 'smtp.example.com',
    smtpPort: '587',
    smtpUser: 'support@northwind.example',
    smtpPassword: '••••••••',
    fromAddress: 'support@northwind.example',
  },
  lastError: null,
};

function renderCard(props = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  return render(
    <QueryClientProvider client={client}>
      <EmailChannelCard integration={null} agents={AGENTS} {...props} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  calls.connected.length = 0;
  calls.settings.length = 0;
  calls.sent.length = 0;
  calls.checked.length = 0;
  calls.polled = 0;

  state.status = { connected: false };
  state.drafts = [];
  state.connectError = null;
  state.sendError = null;
});

// =============================================================================

describe('before a mailbox is connected', () => {
  it('asks for both halves, because they are separate servers', async () => {
    renderCard();

    expect(await screen.findByLabelText(/IMAP host/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/SMTP host/i)).toBeInTheDocument();
    // A customer on Gmail pastes the same app password twice; one on a
    // corporate Exchange does not.
    expect(screen.getByLabelText(/IMAP password/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/SMTP password/i)).toBeInTheDocument();
  });

  it('explains the ports rather than leaving them to guesswork', async () => {
    renderCard();

    // Getting these backwards is the most common connection failure, and it
    // produces a useless error.
    expect(await screen.findByText(/993 for SSL, 143 for STARTTLS/i)).toBeInTheDocument();
    expect(screen.getByText(/587 for STARTTLS, 465 for SSL/i)).toBeInTheDocument();
  });

  it('says an app password is needed', async () => {
    renderCard();
    expect(await screen.findByText(/app password, not your login one/i)).toBeInTheDocument();
  });

  it('will not connect without the essentials', async () => {
    renderCard();
    expect(screen.getByRole('button', { name: /^connect$/i })).toBeDisabled();
  });

  it('sends what was typed', async () => {
    const user = userEvent.setup();
    renderCard();

    await user.type(screen.getByLabelText(/reply-from address/i), 'support@northwind.example');
    await user.type(screen.getByLabelText(/IMAP host/i), 'imap.example.com');
    await user.type(screen.getByLabelText(/IMAP username/i), 'support@northwind.example');
    await user.type(screen.getByLabelText(/IMAP password/i), 'imap-secret');
    await user.type(screen.getByLabelText(/SMTP host/i), 'smtp.example.com');
    await user.type(screen.getByLabelText(/SMTP username/i), 'support@northwind.example');
    await user.type(screen.getByLabelText(/SMTP password/i), 'smtp-secret');

    await user.click(screen.getByRole('button', { name: /^connect$/i }));

    expect(calls.connected[0].type).toBe('EMAIL');
    expect(calls.connected[0].credentials).toMatchObject({
      fromAddress: 'support@northwind.example',
      imapHost: 'imap.example.com',
      imapPassword: 'imap-secret',
      smtpPassword: 'smtp-secret',
    });
  });

  it('puts each problem beside its own field', async () => {
    state.connectError = Object.assign(new Error('Some details are missing.'), {
      details: [{ field: 'fromAddress', message: 'fromAddress is required.' }],
    });

    renderCard();
    expect(await screen.findByText('fromAddress is required.')).toBeInTheDocument();
  });
});

describe('once it is connected', () => {
  beforeEach(() => {
    state.status = { connected: true, autoSend: false, pendingDrafts: 0 };
  });

  it('keeps a stored password when the field is left blank', async () => {
    /*
     * The assertion this file exists for. Sending an empty string would
     * overwrite a working credential with nothing, and the customer cannot
     * retype what they were never shown.
     */
    const user = userEvent.setup();
    renderCard({ integration: CONNECTED });

    const host = await screen.findByLabelText(/IMAP host/i);
    await user.clear(host);
    await user.type(host, 'imap2.example.com');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    expect(calls.connected[0].credentials.imapHost).toBe('imap2.example.com');
    expect(calls.connected[0].credentials).not.toHaveProperty('imapPassword');
    expect(calls.connected[0].credentials).not.toHaveProperty('smtpPassword');
  });

  it('never shows a stored password back', async () => {
    renderCard({ integration: CONNECTED });

    expect(await screen.findByLabelText(/IMAP password/i)).toHaveValue('');
    expect(screen.getByLabelText(/IMAP password/i)).toHaveAttribute(
      'placeholder',
      expect.stringMatching(/stored/i),
    );
    expect(document.body.textContent).not.toContain('••••••••');
  });

  it('shows what the mail server said when it broke', async () => {
    renderCard({
      integration: {
        ...CONNECTED,
        status: 'ERROR',
        lastError: 'Reading failed: Application-specific password required',
      },
    });

    // The server's own words are what tell a customer what to do.
    expect(await screen.findByText(/Application-specific password required/)).toBeInTheDocument();
  });

  it('re-checks and reads the mailbox on request', async () => {
    const user = userEvent.setup();
    renderCard({ integration: CONNECTED });

    await user.click(await screen.findByRole('button', { name: /check connection/i }));
    expect(calls.checked).toEqual(['int-2']);

    await user.click(screen.getByRole('button', { name: /read now/i }));
    expect(calls.polled).toBe(1);
  });
});

describe('auto-send', () => {
  beforeEach(() => {
    state.status = { connected: true, autoSend: false };
  });

  it('is off, and says what turning it on means', async () => {
    renderCard({ integration: CONNECTED });

    expect(await screen.findByText(/Replies wait for you/i)).toBeInTheDocument();
    // Not a checkbox slipped past somebody in a settings grid.
    expect(
      screen.getByText(/answer your customers in your name, without anybody reading it first/i),
    ).toBeInTheDocument();
  });

  it('turns on when asked', async () => {
    const user = userEvent.setup();
    renderCard({ integration: CONNECTED });

    await user.click(await screen.findByRole('button', { name: /let it reply automatically/i }));
    expect(calls.settings).toEqual([{ autoSend: true }]);
  });

  it('can be turned back off', async () => {
    state.status = { connected: true, autoSend: true };
    const user = userEvent.setup();
    renderCard({ integration: CONNECTED });

    expect(await screen.findByText(/Replies send automatically/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /review each reply instead/i }));
    expect(calls.settings).toEqual([{ autoSend: false }]);
  });
});

describe('the review queue', () => {
  const DRAFT = {
    id: 'msg-1',
    to: 'alex@example.com',
    subject: 'Refund question',
    body: 'Refunds are accepted within thirty days of delivery.',
    reason: null,
    citations: [{ chunkId: 'c1', marker: 1, label: 'handbook.md, page 2' }],
  };

  beforeEach(() => {
    state.status = { connected: true, autoSend: false };
    state.drafts = [DRAFT];
  });

  it('shows the reply, who it is for and where it came from', async () => {
    renderCard({ integration: CONNECTED });

    expect(await screen.findByText('alex@example.com')).toBeInTheDocument();
    expect(screen.getByText('Refund question')).toBeInTheDocument();
    expect(screen.getByDisplayValue(/thirty days of delivery/)).toBeInTheDocument();
    expect(screen.getByText(/handbook\.md, page 2/)).toBeInTheDocument();
  });

  it('sends it unchanged', async () => {
    const user = userEvent.setup();
    renderCard({ integration: CONNECTED });

    await user.click(await screen.findByRole('button', { name: /^send$/i }));

    // No `text`, so the server sends what the agent wrote.
    expect(calls.sent).toEqual([{ id: 'msg-1', text: undefined }]);
  });

  it('sends an edit as an edit', async () => {
    const user = userEvent.setup();
    renderCard({ integration: CONNECTED });

    const box = await screen.findByLabelText(/reply to alex@example.com/i);
    await user.clear(box);
    await user.type(box, 'Thirty days from delivery. Anything else?');

    await user.click(screen.getByRole('button', { name: /send edited/i }));

    expect(calls.sent).toEqual([
      { id: 'msg-1', text: 'Thirty days from delivery. Anything else?' },
    ]);
  });

  it('will not send an empty reply', async () => {
    const user = userEvent.setup();
    renderCard({ integration: CONNECTED });

    await user.clear(await screen.findByLabelText(/reply to alex@example.com/i));

    // Emptying it counts as an edit, so the label changes — what matters is
    // that nothing can be sent.
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /^send( edited)?$/i })).toBeDisabled(),
    );
  });

  it('says why a draft is waiting even with auto-send on', async () => {
    /*
     * An email saying "I do not know" is worse than the enquiry sitting there
     * for a person to pick up, so the agent drafts those regardless.
     */
    state.status = { connected: true, autoSend: true };
    state.drafts = [{ ...DRAFT, reason: 'no_context' }];

    renderCard({ integration: CONNECTED });

    expect(await screen.findByText('Not in your documents')).toBeInTheDocument();
  });

  it('shows the server’s refusal', async () => {
    state.sendError = new Error('That reply has already been sent.');
    renderCard({ integration: CONNECTED });

    expect(await screen.findByText('That reply has already been sent.')).toBeInTheDocument();
  });

  it('says when there is nothing waiting', async () => {
    state.drafts = [];
    renderCard({ integration: CONNECTED });

    expect(await screen.findByText(/nothing waiting/i)).toBeInTheDocument();
  });
});
