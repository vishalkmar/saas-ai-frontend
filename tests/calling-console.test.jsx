import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { FeedbackProvider } from '@/components/ui/feedback.jsx';
import { a11yViolations } from './a11y.js';

/** The calling agent's console and our staff's view of it (2026-12-21). */

vi.mock('@/lib/permissions.js', async (original) => ({ ...(await original()), useCan: () => () => true }));
vi.mock('@/lib/auth-context.jsx', async (original) => ({
  ...(await original()),
  useAuth: () => ({ tenant: { id: 't1', name: 'Acme Travels' }, user: { permissions: [] } }),
}));

const server = vi.hoisted(() => ({ agent: null, sent: [], readiness: null, fail: null }));

const AGENT = {
  id: 'c1',
  agentId: 'k1',
  name: 'Asha',
  companyName: 'Acme Travels',
  purpose: 'LEAD',
  language: 'hi-IN',
  languageLabel: 'Hindi',
  accent: 'Indian',
  voice: 'Polly.Kajal-Neural',
  tone: 'friendly',
  status: 'PAUSED',
  approval: 'NONE',
  phoneMode: 'NONE',
  opening: 'नमस्ते',
  instructions: 'Sell Goa.',
  questions: [{ key: 'dates', label: 'Travel dates' }],
  recordCalls: false,
  maxCallMinutes: 5,
  windowStart: 10,
  windowEnd: 19,
  days: [1, 2, 3, 4, 5],
  timezone: 'Asia/Kolkata',
  maxAttempts: 2,
  retryMinutes: 120,
  firstWords: 'नमस्ते, मैं Asha।',
};
const OPTIONS = {
  languages: [
    { id: 'hi-IN', label: 'Hindi', accent: 'Indian', voices: [{ id: 'Polly.Kajal-Neural', label: 'Kajal', gender: 'female' }] },
    { id: 'ta-IN', label: 'Tamil', accent: 'Indian', voices: [{ id: 'ta-voice', label: 'Tamil A', gender: 'male' }] },
  ],
  tones: [{ id: 'friendly', description: 'Warm.' }],
  purposes: [{ id: 'LEAD', goal: 'Find out if they are interested.' }],
  hours: { earliest: 9, latest: 21 },
};
const NOT_READY = {
  canCall: false,
  withinHours: true,
  minutes: { used: 3, included: 100, pricePerExtraMinor: 450, currency: 'INR' },
  steps: [
    { key: 'phone', label: 'Phone number connected', ok: true, help: '' },
    { key: 'approval', label: 'Real calls approved', ok: false, help: 'Ask our team to switch on real calls for you.' },
  ],
};
const CALL = {
  id: 'call-1',
  contactName: 'Ravi',
  phone: '+919876543210',
  direction: 'OUTBOUND',
  status: 'COMPLETED',
  outcome: 'INTERESTED',
  outcomeBy: 'AI',
  converted: false,
  durationSeconds: 61,
  billedMinutes: 2,
  startedAt: '2026-12-21T10:00:00Z',
  tokensIn: 300,
  tokensOut: 60,
  collected: { travel_dates: 'Friday' },
  context: {},
  summary: 'Wants Goa on Friday.',
  transcript: [
    { role: 'agent', text: 'Namaste Ravi', at: '1' },
    { role: 'contact', text: 'Friday please', at: '2' },
  ],
};
const CAMPAIGN = { id: 'p1', name: 'Goa leads', purpose: 'LEAD', status: 'DRAFT', brief: 'Goa', total: 2, done: 0, converted: 0, consentAt: null, createdAt: '2026-12-20T00:00:00Z' };

vi.mock('@/lib/api-client.js', () => {
  const send = (method) =>
    vi.fn(async (path, body) => {
      server.sent.push({ method, path, body });
      if (server.fail) throw server.fail;
      if (path === '/calling/tests') return { data: { id: 'test-1', say: 'नमस्ते', language: 'hi-IN' } };
      if (path.endsWith('/say')) return { data: { say: 'Great. Goodbye.', action: 'end', collected: {} } };
      if (path.endsWith('/end')) return { data: { ...CALL, id: 'test-1', summary: 'Booked.', outcome: 'CONVERTED' } };
      if (path.endsWith('/contacts')) return { data: { added: 1, skipped: [{ phone: '123', reason: 'Not a phone number' }] } };
      if (path === '/calling/agent') return { data: { ...AGENT, ...body } };
      return { data: {} };
    });
  return {
    api: {
      get: vi.fn(async (path) => {
        if (path === '/calling/agent') return { data: { agent: server.agent, options: OPTIONS, readiness: server.readiness, incoming: { voiceUrl: 'https://x/in', statusUrl: 'https://x/st' } } };
        if (path === '/calling/dashboard') {
          if (!server.agent) return { data: { agent: null } };
          return {
            data: {
              agent: server.agent,
              readiness: server.readiness,
              trainedSources: 0,
              days: 30,
              totals: { calls: 4, answered: 2, answerRate: 50, converted: 1, conversionRate: 50, averageSeconds: 61, minutes: 3, waiting: 1, live: 0 },
              outcomes: { INTERESTED: 1, CONVERTED: 1 },
              daily: [{ date: '2026-12-21', calls: 4, answered: 2, converted: 1 }],
              hourly: [{ hour: 11, calls: 4, answered: 2 }],
              live: [],
              recent: [CALL],
            },
          };
        }
        if (path === '/calling/campaigns') return { data: [CAMPAIGN] };
        if (path === '/calling/campaigns/p1') return { data: CAMPAIGN };
        if (path === '/calling/calls') return { data: { calls: [CALL], total: 1 } };
        if (path === '/calling/calls/call-1') return { data: CALL };
        if (path === '/calling/do-not-call') return { data: [] };
        if (path === '/admin/calling') {
          return {
            data: {
              platform: { publicAddress: false, schedulerOn: true, accountConnected: true },
              totals: { workspaces: 1, waitingApproval: 1, calls: 4, minutes: 3, live: 0, costMinor: 250, extraRevenueMinor: 900 },
              workspaces: [
                {
                  tenant: { id: 't1', name: 'Acme Travels' },
                  agent: { name: 'Asha', language: 'hi-IN', status: 'ACTIVE', number: null },
                  controls: { approval: 'PENDING', approvalNote: null, platformNumber: null, maxConcurrent: 2, dailyCallLimit: 100, monthlyMinuteCap: null, allowedPrefixes: ['+91'] },
                  usage: { calls: 4, answered: 2, tokens: 12345 },
                  money: { currency: 'INR', minutesUsed: 3, includedMinutes: 1, extraRevenueMinor: 900, aiCostMinor: 100, lineCostMinor: 150 },
                },
              ],
            },
          };
        }
        return { data: [] };
      }),
      post: send('post'),
      patch: send('patch'),
      put: send('put'),
      delete: send('delete'),
    },
  };
});

const pages = {
  dashboard: (await import('@/pages/calling/CallingDashboard.jsx')).CallingDashboard,
  setup: (await import('@/pages/calling/CallingSetup.jsx')).CallingSetup,
  calls: (await import('@/pages/calling/CallsPage.jsx')).CallsPage,
  campaign: (await import('@/pages/calling/CampaignDetail.jsx')).CampaignDetail,
  test: (await import('@/pages/calling/CallingTest.jsx')).CallingTest,
  phone: (await import('@/pages/calling/CallingPhone.jsx')).CallingPhone,
  admin: (await import('@/pages/admin/AdminCallingPage.jsx')).AdminCallingPage,
};

function Where() {
  const { pathname, search } = useLocation();
  return <p data-testid="where">{pathname + search}</p>;
}

function mount(name, at = '/app/calling') {
  const Page = pages[name];
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <FeedbackProvider>
        <MemoryRouter initialEntries={[at]}>
          <Routes>
            <Route path="/app/calling/campaigns/:id" element={<Page />} />
            <Route path="*" element={<Page />} />
          </Routes>
          <Where />
        </MemoryRouter>
      </FeedbackProvider>
    </QueryClientProvider>,
  );
}

// Four hundred time zones make jsdom's role queries crawl; two say as much.
Intl.supportedValuesOf = () => ['Asia/Kolkata', 'Asia/Dubai'];

beforeEach(() => {
  server.agent = AGENT;
  server.readiness = NOT_READY;
  server.sent = [];
  server.fail = null;
});

describe('dashboard', () => {
  it('starts with creating the agent', async () => {
    server.agent = null;
    mount('dashboard');
    expect(await screen.findByRole('link', { name: 'Create the calling agent' })).toHaveAttribute('href', '/app/calling/setup');
  });

  it('shows what is missing, the figures and the latest calls', async () => {
    const { container } = mount('dashboard');
    expect(await screen.findByText('Real calls approved')).toBeInTheDocument();
    expect(screen.getByText('3 / 100')).toBeInTheDocument();
    expect(screen.getByText('Then ₹4.50 a minute')).toBeInTheDocument();
    expect(screen.getByText('Ravi')).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Answer rate by hour: 11:00 50%' })).toBeInTheDocument();
    expect(await a11yViolations(container)).toEqual([]);

    await userEvent.setup().click(screen.getByRole('button', { name: 'Switch on' }));
    expect(server.sent).toEqual([{ method: 'patch', path: '/calling/agent', body: { status: 'ACTIVE' } }]);
  });
});

describe('setup', () => {
  it('creates an agent with a voice of the chosen language', async () => {
    server.agent = null;
    const user = userEvent.setup();
    mount('setup');
    await user.type(await screen.findByLabelText('Agent’s name'), 'Meena');
    await user.selectOptions(screen.getByLabelText('Language and accent'), 'ta-IN');
    await user.click(screen.getByRole('button', { name: 'Create calling agent' }));
    await waitFor(() => expect(server.sent).toHaveLength(1));
    expect(server.sent[0].body).toMatchObject({ name: 'Meena', companyName: 'Acme Travels', language: 'ta-IN', voice: 'ta-voice' });
  });

  it('saves only what can be edited, and names new questions', async () => {
    const user = userEvent.setup();
    const { container } = mount('setup');
    expect(await screen.findByText(AGENT.firstWords)).toBeInTheDocument();
    for (const label of ['Travel dates?', 'कितने लोग?']) {
      await user.click(screen.getByRole('button', { name: 'Add a question' }));
      await user.type(screen.getAllByLabelText(/^Question/).at(-1), label);
    }
    await user.click(screen.getByRole('checkbox', { name: 'Sat' }));
    expect(await a11yViolations(container)).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(server.sent).toHaveLength(1));
    const { body } = server.sent[0];
    expect(body.questions.map((entry) => entry.key)).toEqual(['dates', 'travel_dates', 'question']);
    expect(body.days).toEqual([1, 2, 3, 4, 5, 6]);
    for (const hidden of ['id', 'agentId', 'approval', 'status', 'firstWords']) expect(body).not.toHaveProperty(hidden);
  });
});

describe('calls', () => {
  it('opens a call from its address, and a person’s mark is sent', async () => {
    const user = userEvent.setup();
    mount('calls', '/app/calling/calls?call=call-1');
    const dialog = await screen.findByRole('dialog', { name: 'Call with Ravi' });
    expect(await within(dialog).findByText('Friday please')).toBeInTheDocument();
    expect(within(dialog).getByText('travel dates')).toBeInTheDocument();
    await user.selectOptions(within(dialog).getByLabelText('Result'), 'CONVERTED');
    expect(within(dialog).getByRole('checkbox', { name: 'This call converted' })).toBeChecked();
    expect(await a11yViolations(dialog)).toEqual([]);
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(server.sent).toHaveLength(1));
    expect(server.sent[0]).toEqual({ method: 'patch', path: '/calling/calls/call-1', body: { outcome: 'CONVERTED', converted: true, notes: '' } });
  });

  it('will not call somebody who has not agreed', async () => {
    const user = userEvent.setup();
    mount('calls', '/app/calling/calls');
    await user.click(await screen.findByRole('button', { name: 'Call somebody' }));
    await user.type(screen.getByLabelText('Phone number'), '9876543210');
    await user.type(screen.getByLabelText('What the agent should know about them'), 'trip: Goa');
    expect(screen.getByRole('button', { name: 'Call' })).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: /agreed to be called/ }));
    await user.click(screen.getByRole('button', { name: 'Call' }));
    await waitFor(() => expect(server.sent).toHaveLength(1));
    expect(server.sent[0].body).toEqual({ phone: '9876543210', context: { trip: 'Goa' }, consent: true });
  });
});

describe('a campaign', () => {
  it('adds a pasted list, reports who was left out, and starts only with consent', async () => {
    const user = userEvent.setup();
    const { container } = mount('campaign', '/app/calling/campaigns/p1');
    await user.click(await screen.findByLabelText('List'));
    await user.paste('phone,name,city\n9876543210,Meera,Pune\n123,Bad,X');
    expect(screen.getByText('The agent will also know: city')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add 2 people' }));
    expect(await screen.findByText(/Added 1. Left out 1/)).toBeInTheDocument();
    expect(screen.getByText('123: Not a phone number')).toBeInTheDocument();
    expect(server.sent[0].body.contacts[0]).toEqual({ phone: '9876543210', name: 'Meera', context: { city: 'Pune' } });
    expect(await a11yViolations(container)).toEqual([]);

    await user.click(screen.getByRole('button', { name: 'Start calling' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('button', { name: 'Start' })).toBeDisabled();
    await user.click(within(dialog).getByRole('checkbox'));
    await user.click(within(dialog).getByRole('button', { name: 'Start' }));
    await waitFor(() => expect(server.sent.at(-1)).toEqual({ method: 'post', path: '/calling/campaigns/p1/status', body: { status: 'RUNNING', consent: true } }));
  });
});

describe('a test call', () => {
  it('talks by typing where the browser cannot listen, and shows the mark', async () => {
    const user = userEvent.setup();
    const { container } = mount('test');
    await user.click(await screen.findByRole('button', { name: 'Start test call' }));
    expect(await screen.findByText('नमस्ते')).toBeInTheDocument();
    expect(screen.getByText(/This browser cannot listen/)).toBeInTheDocument();
    await user.type(screen.getByLabelText('Your reply'), 'Book it{Enter}');
    expect(await screen.findByText('Great. Goodbye.')).toBeInTheDocument();
    expect(screen.getByText(/The agent has finished the call/)).toBeInTheDocument();
    expect(await a11yViolations(container)).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'End call' }));
    expect(await screen.findByText('Booked.')).toBeInTheDocument();
  });

  it('gives the words back when they could not be sent', async () => {
    const user = userEvent.setup();
    mount('test');
    await user.click(await screen.findByRole('button', { name: 'Start test call' }));
    await screen.findByText('नमस्ते');
    server.fail = new Error('The AI is busy.');
    await user.type(screen.getByLabelText('Your reply'), 'Book it{Enter}');
    expect(await screen.findByText('The AI is busy.')).toBeInTheDocument();
    expect(screen.getByLabelText('Your reply')).toHaveValue('Book it');
  });
});

describe('going live', () => {
  it('connects a number without ever showing the token, and asks for approval', async () => {
    const user = userEvent.setup();
    const { container } = mount('phone');
    expect(await screen.findByLabelText('Auth Token')).toHaveAttribute('type', 'password');
    await user.click(screen.getByRole('button', { name: 'Ask for real calls' }));
    await waitFor(() => expect(server.sent[0]).toMatchObject({ path: '/calling/approval' }));
    expect(await a11yViolations(container)).toEqual([]);
  });
});

describe('our staff', () => {
  it('see use, cost and price, and approve or limit a workspace', async () => {
    const user = userEvent.setup();
    const { container } = mount('admin', '/admin/calling');
    expect(await screen.findByText('12,345')).toBeInTheDocument();
    expect(screen.getByText(/API_PUBLIC_URL is not a public https address/)).toBeInTheDocument();
    expect(await a11yViolations(container)).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Manage Acme Travels' }));
    await user.selectOptions(screen.getByLabelText('Real calls'), 'APPROVED');
    await user.clear(screen.getByLabelText('Countries it may call'));
    await user.type(screen.getByLabelText('Countries it may call'), '+91, +971');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(server.sent).toHaveLength(1));
    expect(server.sent[0]).toMatchObject({
      path: '/admin/calling/tenants/t1',
      body: { approval: 'APPROVED', allowedPrefixes: ['+91', '+971'], monthlyMinuteCap: null },
    });
  });
});
