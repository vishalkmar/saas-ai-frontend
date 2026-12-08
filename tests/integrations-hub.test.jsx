import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { a11yViolations } from './a11y.js';

// Phase 40.6: these screens hide what the viewer may not do; this file is
// about the screen itself, so the viewer here may do everything.
vi.mock('@/lib/permissions.js', async (original) => ({ ...(await original()), useCan: () => () => true }));

/**
 * The Integrations Hub and the WhatsApp setup (modules 22.06, 22.07).
 *
 * Two things here can genuinely hurt somebody:
 *
 * 1. **A blank secret field must mean "leave what is stored alone".** The server
 *    never returns a token, so a form that sent an empty string would wipe a
 *    working connection with something the customer cannot retype.
 * 2. **The 24-hour rule has to be visible before it is hit.** Somebody testing a
 *    fresh connection meets it on their first attempt, and by then any error
 *    message arrives after the confusion.
 */

const calls = vi.hoisted(() => ({ connected: [], checked: [], disconnected: [], tested: [] }));
const state = vi.hoisted(() => ({
  integrations: [],
  whatsapp: {},
  connectError: null,
  testError: null,
  features: { whatsapp: true, email_channel: true, custom_database: true, api_access: true },
  webhooks: [],
  created: [],
}));

vi.mock('@/lib/api/tenant.js', () => ({
  useTenantOverview: () => ({
    isLoading: false,
    isError: false,
    data: { agents: { list: [{ id: 'agent-1', name: 'Support', isDefault: true }] } },
  }),
  // The plan, for which tiles are locked (Phase 37 hub).
  useWorkspace: () => ({
    isPending: false,
    data: { plan: { features: state.features, quotas: {} }, usage: {} },
  }),
}));

vi.mock('@/lib/api/webhooks.js', () => ({
  useWebhookEndpoints: () => ({ isLoading: false, error: null, data: state.webhooks, refetch: () => {} }),
  useWebhookEvents: () => ({
    isLoading: false,
    data: ['agent.training_completed', 'billing.payment_succeeded', 'conversation.started'],
  }),
  useCreateWebhook: () => ({
    mutateAsync: async (body) => {
      state.created.push(body);
      return { data: { id: 'wh-1', ...body, secret: 'whsec_shown_once_123' } };
    },
    isPending: false,
    isError: false,
  }),
  useUpdateWebhook: () => ({ mutateAsync: async () => ({}), isPending: false }),
  useDeleteWebhook: () => ({ mutateAsync: async () => null, isPending: false }),
  useRotateWebhookSecret: () => ({
    mutateAsync: async () => ({ data: { secret: 'whsec_rotated' } }),
    isPending: false,
  }),
  useTestWebhook: () => ({
    mutateAsync: async () => ({ data: { ok: true, responseStatus: 200 } }),
    isPending: false,
  }),
}));

vi.mock('@/lib/api/integrations.js', () => ({
  integrationKeys: { all: ['integrations'] },
  useIntegrations: () => ({ isLoading: false, isError: false, data: state.integrations }),
  // The widget card sits on this page too. It has its own tests; here it only
  // needs to render without reaching for the network.
  useWidgetSettings: () => ({ isLoading: false, isError: false, data: null }),
  useConfigureWidget: () => ({ mutate: vi.fn(), isPending: false, isError: false }),
  useDisableWidget: () => ({ mutate: vi.fn(), isPending: false }),
  useIntegrationCatalog: () => ({
    isLoading: false,
    data: [{ type: 'WHATSAPP', label: 'WhatsApp Business', feature: 'whatsapp', required: [] }],
  }),
  useWhatsappStatus: () => ({ isLoading: false, data: state.whatsapp }),
  useConnectIntegration: () => ({
    mutate: (body, options) => {
      calls.connected.push(body);
      if (!state.connectError) options?.onSuccess?.();
    },
    isPending: false,
    error: state.connectError,
  }),
  useCheckIntegration: () => ({
    mutate: (id) => calls.checked.push(id),
    isPending: false,
  }),
  useDisconnectIntegration: () => ({
    mutate: (id) => calls.disconnected.push(id),
    isPending: false,
  }),
  useWhatsappTest: () => ({
    mutate: (body) => calls.tested.push(body),
    isPending: false,
    isError: Boolean(state.testError),
    isSuccess: false,
    error: state.testError,
  }),
  useWhatsappTemplate: () => ({ mutate: vi.fn(), isPending: false }),

  /*
   * The hub renders the email card too. Nothing here asserts on it — that has
   * its own file — so these are the quietest possible stand-ins.
   */
  useEmailStatus: () => ({ isLoading: false, data: { connected: false } }),
  useEmailDrafts: () => ({ isLoading: false, data: [] }),
  useEmailSettings: () => ({ mutate: vi.fn(), isPending: false }),
  useSendDraft: () => ({ mutate: vi.fn(), isPending: false, isSuccess: false, isError: false }),
  usePollMailbox: () => ({ mutate: vi.fn(), isPending: false }),

  // The database card too. Each has its own file; these keep the hub quiet.
  useDatabaseStatus: () => ({ isLoading: false, data: { connected: false } }),
  useDatabaseSchema: () => ({ isLoading: false, isError: false, data: [] }),
  useQueryLog: () => ({ isLoading: false, data: [] }),
  useShareTables: () => ({ mutate: vi.fn(), isPending: false, isError: false }),
  useTryQuestion: () => ({ mutate: vi.fn(), isPending: false, isError: false }),
}));

const { IntegrationsHub } = await import('@/pages/tenant/IntegrationsHub.jsx');
const { FeedbackProvider } = await import('@/components/ui/feedback.jsx');

const CONNECTED = {
  id: 'int-1',
  type: 'WHATSAPP',
  status: 'CONNECTED',
  agent: { id: 'agent-1', name: 'Support' },
  // As the server reports it: set, and nothing more.
  credentials: { accessToken: '••••••••', appSecret: '••••••••', phoneNumberId: '109876543210987' },
  lastError: null,
};

/**
 * The hub is a grid; each integration's form opens in a side panel, chosen by
 * `?connect=`. The WhatsApp tests below open its panel directly.
 */
function renderHub(at = '/app/integrations?connect=whatsapp') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[at]}>
        <FeedbackProvider>
          <IntegrationsHub />
        </FeedbackProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/**
 * The WhatsApp card.
 *
 * The hub shows two near-identical connection forms, so everything here is
 * scoped to one of them — otherwise "Connect" and "Not connected" match both.
 */
const whatsappCard = () => screen.findByRole('region', { name: 'WhatsApp Business' });

beforeEach(() => {
  calls.connected.length = 0;
  calls.checked.length = 0;
  calls.disconnected.length = 0;
  calls.tested.length = 0;

  state.integrations = [];
  state.whatsapp = {
    connected: false,
    reason: 'WhatsApp is not connected.',
    webhookUrl: 'https://api.example.com/v1/webhooks/whatsapp',
  };
  state.connectError = null;
  state.testError = null;
  state.features = { whatsapp: true, email_channel: true, custom_database: true, api_access: true };
  state.webhooks = [];
  state.created = [];
});

// =============================================================================

describe('before anything is connected', () => {
  it('offers WhatsApp with an empty form', async () => {
    renderHub();

    const card = await whatsappCard();

    expect(within(card).getByText('Not connected')).toBeInTheDocument();
    expect(within(card).getByLabelText(/access token/i)).toHaveValue('');
    // No connection, so nothing to test yet.
    expect(within(card).queryByRole('button', { name: /send test/i })).not.toBeInTheDocument();
  });

  it('shows the callback URL the server gave it', async () => {
    renderHub();

    /*
     * From the server, not built in the browser: the dashboard and the API are
     * different hosts on a real deployment, and Meta needs the one it can reach.
     */
    expect(await screen.findByText('https://api.example.com/v1/webhooks/whatsapp')).toBeInTheDocument();
  });

  it('will not connect without the phone number id', async () => {
    renderHub();
    const card = await whatsappCard();
    expect(within(card).getByRole('button', { name: /^connect$/i })).toBeDisabled();
  });

  it('sends what was typed', async () => {
    const user = userEvent.setup();
    renderHub();

    const card = await whatsappCard();

    await user.type(within(card).getByLabelText(/phone number id/i), '109876543210987');
    await user.type(within(card).getByLabelText(/access token/i), 'EAAG-the-token');
    await user.type(within(card).getByLabelText(/app secret/i), 'the-app-secret');
    await user.click(within(card).getByRole('button', { name: /^connect$/i }));

    expect(calls.connected[0]).toEqual({
      type: 'WHATSAPP',
      agentId: 'agent-1',
      credentials: {
        phoneNumberId: '109876543210987',
        accessToken: 'EAAG-the-token',
        appSecret: 'the-app-secret',
      },
    });
  });

  it('puts each problem beside its own field', async () => {
    state.connectError = Object.assign(new Error('Some details are missing.'), {
      details: [{ field: 'accessToken', message: 'accessToken is required.' }],
    });

    renderHub();

    expect(await screen.findByText('accessToken is required.')).toBeInTheDocument();
  });
});

describe('once it is connected', () => {
  beforeEach(() => {
    state.integrations = [CONNECTED];
    state.whatsapp = {
      connected: true,
      status: 'CONNECTED',
      displayNumber: '+44 161 496 0000',
      verifiedName: 'Northwind Tools',
      qualityRating: 'GREEN',
      webhookUrl: 'https://api.example.com/v1/webhooks/whatsapp',
    };
  });

  it('shows what Meta says about the number', async () => {
    renderHub();

    expect(within(await whatsappCard()).getByText('Connected')).toBeInTheDocument();
    expect(screen.getByText('+44 161 496 0000')).toBeInTheDocument();
    expect(screen.getByText('Northwind Tools')).toBeInTheDocument();
    expect(screen.getByText('Good')).toBeInTheDocument();
  });

  it('warns when the number is at risk of being cut off', async () => {
    state.whatsapp = { ...state.whatsapp, qualityRating: 'RED' };
    renderHub();

    // A number Meta has downgraded to RED stops being able to send. A customer
    // should see that coming rather than find out when messages stop.
    expect(await screen.findByText(/Meta may stop delivery/i)).toBeInTheDocument();
  });

  it('never shows a stored secret back', async () => {
    renderHub();

    within(await whatsappCard()).getByText('Connected');

    // Empty inputs, with a placeholder that explains why.
    expect(screen.getByLabelText(/access token/i)).toHaveValue('');
    expect(screen.getByLabelText(/access token/i)).toHaveAttribute(
      'placeholder',
      expect.stringMatching(/stored/i),
    );
    expect(document.body.textContent).not.toContain('••••••••');
  });

  it('leaves a stored secret alone when the field is left blank', async () => {
    /*
     * The assertion this file exists for. Sending an empty string would
     * overwrite a working token with nothing — and the customer cannot retype
     * what they were never shown.
     */
    const user = userEvent.setup();
    renderHub();

    const phone = await screen.findByLabelText(/phone number id/i);
    await user.clear(phone);
    await user.type(phone, '222222222222222');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    expect(calls.connected[0].credentials).toEqual({ phoneNumberId: '222222222222222' });
    expect(calls.connected[0].credentials).not.toHaveProperty('accessToken');
  });

  it('re-checks and disconnects on request', async () => {
    const user = userEvent.setup();
    renderHub();

    await user.click(await screen.findByRole('button', { name: /check connection/i }));
    expect(calls.checked).toEqual(['int-1']);

    await user.click(screen.getByRole('button', { name: /disconnect/i }));
    expect(calls.disconnected).toEqual(['int-1']);
  });

  it('shows what Meta reported when the connection broke', async () => {
    state.integrations = [
      {
        ...CONNECTED,
        status: 'ERROR',
        lastError: 'Error validating access token: Session has expired.',
      },
    ];

    renderHub();

    expect(within(await whatsappCard()).getByText('Needs attention')).toBeInTheDocument();
    // Meta's own words tell a customer exactly what to do.
    expect(screen.getByText(/Session has expired/)).toBeInTheDocument();
  });
});

describe('the test send', () => {
  beforeEach(() => {
    state.integrations = [CONNECTED];
    state.whatsapp = {
      connected: true,
      status: 'CONNECTED',
      webhookUrl: 'https://api.example.com/v1/webhooks/whatsapp',
    };
  });

  it('explains the 24-hour rule before anybody hits it', async () => {
    renderHub();

    /*
     * Somebody testing a fresh connection meets this on their first attempt.
     * Explaining it afterwards, however clearly, arrives after the confusion.
     */
    expect(await screen.findByText(/does not let a business message somebody first/i)).toBeInTheDocument();
  });

  it('sends to the number that was typed', async () => {
    const user = userEvent.setup();
    renderHub();

    await user.type(await screen.findByPlaceholderText('+44 7700 900123'), '+44 7700 900123');
    await user.click(screen.getByRole('button', { name: /send test/i }));

    expect(calls.tested).toEqual([{ to: '+44 7700 900123' }]);
  });

  it('will not send to nothing', async () => {
    renderHub();
    expect(await screen.findByRole('button', { name: /send test/i })).toBeDisabled();
  });

  it('shows the server’s explanation rather than an error code', async () => {
    state.testError = new Error(
      'WhatsApp will not let a business message somebody first. Send a message to your number from that phone, then try again.',
    );

    renderHub();

    expect(await screen.findByText(/Send a message to your number from that phone/)).toBeInTheDocument();
  });
});

describe('every channel', () => {
  it('has a card that opens its own setup form, with nothing left promised for later', async () => {
    /*
     * Each channel the platform supports is a card in the hub, and each card
     * opens the real form in a side panel (Phase 37 hub). Integrations not
     * built yet are listed separately as "Coming soon", never as a form.
     */
    const forms = {
      whatsapp: /whatsapp business/i,
      email: /email channel/i,
      database: /database connection/i,
      widget: /website widget/i,
    };
    for (const [key, name] of Object.entries(forms)) {
      const { unmount } = renderHub(`/app/integrations?connect=${key}`);
      expect(await screen.findByRole('region', { name })).toBeInTheDocument();
      unmount();
    }

    renderHub('/app/integrations');
    expect(screen.queryByText(/not yet available/i)).not.toBeInTheDocument();
  });
});

describe('the hub as a grid of integrations', () => {
  it('shows every integration as a card with its status, and what is coming as not clickable', async () => {
    state.integrations = [CONNECTED];
    const { container } = renderHub('/app/integrations');

    expect(screen.getByRole('heading', { level: 1, name: 'Integrations' })).toBeInTheDocument();
    const channels = screen.getByRole('region', { name: 'Channels' });
    const whatsapp = within(channels).getByRole('button', { name: /WhatsApp Business/ });
    expect(whatsapp).toHaveTextContent('Connected');
    expect(within(channels).getByRole('button', { name: /Email inbox/ })).toHaveTextContent('Connect');
    expect(within(channels).getByRole('link', { name: /API & SDKs/ })).toHaveAttribute(
      'href',
      '/app/api-keys',
    );

    const data = screen.getByRole('region', { name: 'Data & automation' });
    expect(within(data).getByRole('button', { name: /Your database/ })).toBeInTheDocument();
    expect(within(data).getByRole('button', { name: /Webhooks/ })).toBeInTheDocument();

    const soon = screen.getByRole('region', { name: 'Coming soon' });
    expect(within(soon).getByText('Shopify')).toBeInTheDocument();
    expect(within(soon).queryByRole('button')).toBeNull();
    expect(within(soon).queryByRole('link')).toBeNull();

    expect(await a11yViolations(container)).toEqual([]);
  });

  it('opens a card into a side panel that says how it works, then the form', async () => {
    const user = userEvent.setup();
    renderHub('/app/integrations');

    await user.click(screen.getByRole('button', { name: /Email inbox/ }));
    const panel = screen.getByRole('dialog', { name: 'Email inbox' });
    expect(within(panel).getByText('How it works once connected')).toBeInTheDocument();
    expect(within(panel).getByText(/a person approves each draft/)).toBeInTheDocument();
    expect(within(panel).getByText(/You will need:/)).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('marks what the plan does not include, and explains instead of offering a form', async () => {
    const user = userEvent.setup();
    state.features = { ...state.features, custom_database: false };
    renderHub('/app/integrations');

    const tile = screen.getByRole('button', { name: /Your database/ });
    expect(tile).toHaveTextContent('Upgrade');
    await user.click(tile);
    const panel = screen.getByRole('dialog', { name: 'Your database' });
    expect(within(panel).getByText('How it works once connected')).toBeInTheDocument();
    expect(within(panel).getByText(/not in your plan/)).toBeInTheDocument();
  });

  it('adds a webhook endpoint and shows its signing secret once', async () => {
    const user = userEvent.setup();
    renderHub('/app/integrations?connect=webhooks');
    const panel = screen.getByRole('dialog', { name: 'Webhooks' });

    await user.click(within(panel).getByRole('button', { name: 'Add endpoint' }));
    const url = within(panel).getByLabelText('Endpoint URL');
    await user.clear(url);
    await user.type(url, 'https://hooks.example.com/agent');
    await user.click(within(panel).getByRole('checkbox', { name: 'payment succeeded' }));
    await user.click(within(panel).getByRole('button', { name: 'Add endpoint' }));

    expect(state.created).toEqual([
      { url: 'https://hooks.example.com/agent', events: ['billing.payment_succeeded'] },
    ]);
    expect(within(panel).getByText('whsec_shown_once_123')).toBeInTheDocument();
    expect(within(panel).getByText(/not shown again/)).toBeInTheDocument();
  });
});

describe('Telegram', () => {
  it('connects with just the bot token, after saying where to get one', async () => {
    const user = userEvent.setup();
    renderHub('/app/integrations?connect=telegram');
    const card = await screen.findByRole('region', { name: 'Telegram' });

    expect(within(card).getByRole('link', { name: '@BotFather' })).toHaveAttribute(
      'href',
      'https://t.me/BotFather',
    );
    expect(within(card).getByRole('button', { name: 'Connect' })).toBeDisabled();

    await user.type(
      within(card).getByLabelText('Bot token'),
      '7012345678:AAHk3jQ9xZ_vLpR2mN8sT4uW6yB1cD5eF7g',
    );
    await user.click(within(card).getByRole('button', { name: 'Connect' }));

    expect(calls.connected).toEqual([
      {
        type: 'TELEGRAM',
        agentId: 'agent-1',
        credentials: { botToken: '7012345678:AAHk3jQ9xZ_vLpR2mN8sT4uW6yB1cD5eF7g' },
      },
    ]);
  });

  it('once connected, links to the bot and says how messages arrive', async () => {
    state.integrations = [
      {
        id: 'int-tg',
        type: 'TELEGRAM',
        status: 'CONNECTED',
        agent: { id: 'agent-1', name: 'Support' },
        credentials: { botId: '7012345678', botToken: '••••••••' },
        config: {
          botUsername: 'acme_help_bot',
          botName: 'Acme Help',
          mode: 'polling',
          link: 'https://t.me/acme_help_bot',
        },
        lastError: null,
      },
    ];
    const { container } = renderHub('/app/integrations?connect=telegram');
    const card = await screen.findByRole('region', { name: 'Telegram' });

    expect(within(card).getByRole('link', { name: '@acme_help_bot' })).toHaveAttribute(
      'href',
      'https://t.me/acme_help_bot',
    );
    expect(within(card).getByText(/fetches new messages every few seconds/)).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: /Open in Telegram/ })).toHaveAttribute(
      'href',
      'https://t.me/acme_help_bot',
    );
    expect(within(card).queryByDisplayValue(/AAHk/)).toBeNull();
    expect(await a11yViolations(container)).toEqual([]);
  });
});
