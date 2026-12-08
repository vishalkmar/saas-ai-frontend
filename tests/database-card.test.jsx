import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Phase 40.6: these screens hide what the viewer may not do; this file is
// about the screen itself, so the viewer here may do everything.
vi.mock('@/lib/permissions.js', async (original) => ({ ...(await original()), useCan: () => () => true }));

/**
 * The database connector screen (module 24.07).
 *
 * A customer is being asked to point a language model at their production
 * database. What this screen has to do is make the promise *checkable* rather
 * than asking to be believed — so the tests are about whether the things that
 * would let somebody verify it are actually on the page:
 *
 * - what is enforced, stated before the form;
 * - a loud warning when the account they gave can write;
 * - sharing as an explicit act per table, nothing on by default;
 * - the SQL the agent wrote, and every query it was refused.
 */

const calls = vi.hoisted(() => ({ connected: [], shared: [], tried: [], checked: [] }));
const state = vi.hoisted(() => ({
  status: {},
  schema: [],
  log: [],
  connectError: null,
  tryResult: null,
}));

vi.mock('@/lib/api/integrations.js', () => ({
  integrationKeys: { all: ['integrations'] },
  useDatabaseStatus: () => ({ isLoading: false, data: state.status }),
  useDatabaseSchema: () => ({ isLoading: false, isError: false, data: state.schema }),
  useQueryLog: () => ({ isLoading: false, data: state.log }),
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
  useShareTables: () => ({
    mutate: (tables) => calls.shared.push(tables),
    isPending: false,
    isError: false,
  }),
  useTryQuestion: () => ({
    mutate: (question) => calls.tried.push(question),
    data: state.tryResult ? { data: state.tryResult } : undefined,
    isPending: false,
    isError: false,
  }),
}));

const { DatabaseCard } = await import('@/components/DatabaseCard.jsx');

const AGENTS = [{ id: 'agent-1', name: 'Support' }];

const CONNECTED = {
  id: 'int-3',
  type: 'DATABASE',
  status: 'CONNECTED',
  agent: { id: 'agent-1', name: 'Support' },
  credentials: {
    engine: 'postgres',
    host: 'db.example.com',
    port: '5432',
    database: 'production',
    user: 'agent_readonly',
    // As the server reports it: set, and nothing more.
    password: '••••••••',
  },
  lastError: null,
};

const SCHEMA = [
  {
    qualified: 'public.orders',
    schema: 'public',
    name: 'orders',
    kind: 'table',
    shared: true,
    columns: [{ name: 'id', type: 'integer' }, { name: 'total', type: 'numeric' }],
  },
  {
    qualified: 'public.salaries',
    schema: 'public',
    name: 'salaries',
    kind: 'table',
    shared: false,
    columns: [{ name: 'amount', type: 'numeric' }],
  },
  {
    qualified: 'public.order_summary',
    schema: 'public',
    name: 'order_summary',
    kind: 'view',
    shared: false,
    columns: [{ name: 'total', type: 'numeric' }],
  },
];

function renderCard(props = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  return render(
    <QueryClientProvider client={client}>
      <DatabaseCard integration={null} agents={AGENTS} {...props} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  calls.connected.length = 0;
  calls.shared.length = 0;
  calls.tried.length = 0;
  calls.checked.length = 0;

  state.status = { connected: false };
  state.schema = [];
  state.log = [];
  state.connectError = null;
  state.tryResult = null;
});

// =============================================================================

describe('what the screen promises', () => {
  it('says what is enforced before asking for anything', () => {
    renderCard();

    /*
     * Not reassurance — a list of mechanisms somebody technical can check.
     * "Trust us" is what every product says.
     */
    expect(screen.getByText(/Reading only, three ways over/i)).toBeInTheDocument();
    expect(screen.getByText(/Anything but one SELECT over your shared tables is refused/i)).toBeInTheDocument();
    expect(screen.getByText(/read-only transaction with a ten-second limit/i)).toBeInTheDocument();
    expect(screen.getByText(/tell you if it can/i)).toBeInTheDocument();
  });

  it('asks for a dedicated read-only account', () => {
    renderCard();
    expect(screen.getByText(/Create a dedicated account with/i)).toBeInTheDocument();
  });
});

describe('connecting', () => {
  it('will not connect without the essentials', () => {
    renderCard();
    expect(screen.getByRole('button', { name: /^connect$/i })).toBeDisabled();
  });

  it('sends what was typed', async () => {
    const user = userEvent.setup();
    renderCard();

    await user.type(screen.getByLabelText(/^host$/i), 'db.example.com');
    await user.type(screen.getByLabelText(/^database$/i), 'production');
    await user.type(screen.getByLabelText(/^username$/i), 'agent_readonly');
    await user.type(screen.getByLabelText(/^password$/i), 'pw');

    await user.click(screen.getByRole('button', { name: /^connect$/i }));

    expect(calls.connected[0]).toMatchObject({
      type: 'DATABASE',
      credentials: {
        engine: 'postgres',
        host: 'db.example.com',
        database: 'production',
        user: 'agent_readonly',
        password: 'pw',
      },
    });
  });

  it('moves the default port when the engine changes', async () => {
    // A customer who switches to MySQL and leaves 5432 gets a connection error
    // that says nothing useful.
    const user = userEvent.setup();
    renderCard();

    await user.selectOptions(screen.getByLabelText(/^engine$/i), 'mysql');
    expect(screen.getByLabelText(/^port$/i)).toHaveValue('3306');
  });

  it('keeps a stored password when the field is left blank', async () => {
    const user = userEvent.setup();
    renderCard({ integration: CONNECTED });

    const host = screen.getByLabelText(/^host$/i);
    await user.clear(host);
    await user.type(host, 'db2.example.com');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    expect(calls.connected[0].credentials.host).toBe('db2.example.com');
    expect(calls.connected[0].credentials).not.toHaveProperty('password');
  });

  it('never shows the stored password back', () => {
    renderCard({ integration: CONNECTED });

    expect(screen.getByLabelText(/^password$/i)).toHaveValue('');
    expect(document.body.textContent).not.toContain('••••••••');
    // The host and user stay readable — they are how somebody recognises which
    // connection this is.
    expect(screen.getByLabelText(/^host$/i)).toHaveValue('db.example.com');
  });

  it('shows the database’s own error', () => {
    renderCard({
      integration: {
        ...CONNECTED,
        status: 'ERROR',
        lastError: 'password authentication failed for user "agent_readonly"',
      },
    });

    expect(screen.getByText(/password authentication failed/)).toBeInTheDocument();
  });
});

describe('when the account can write', () => {
  beforeEach(() => {
    state.status = { connected: true, writable: true, allowedTables: [] };
    state.schema = SCHEMA;
  });

  it('warns loudly, before anybody asks the agent anything', () => {
    /*
     * The most important thing on this screen. A customer who pasted their
     * application's main credentials should see it now, not discover it later.
     */
    renderCard({ integration: CONNECTED });

    expect(screen.getByText(/This account can modify your data/i)).toBeInTheDocument();
    expect(screen.getByText(/one mistake away from something that does/i)).toBeInTheDocument();
  });

  it('says nothing when the account is properly restricted', () => {
    state.status = { connected: true, writable: false, allowedTables: [] };
    renderCard({ integration: CONNECTED });

    expect(screen.queryByText(/can modify your data/i)).not.toBeInTheDocument();
  });
});

describe('sharing tables', () => {
  beforeEach(() => {
    state.status = { connected: true, writable: false, allowedTables: ['public.orders'] };
    state.schema = SCHEMA;
  });

  it('shows every table with only the shared ones ticked', () => {
    renderCard({ integration: CONNECTED });

    expect(screen.getByRole('checkbox', { name: /public\.orders/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /public\.salaries/ })).not.toBeChecked();
  });

  it('marks a view as a view', () => {
    // Often the safer choice: it exposes the columns a customer wants without
    // the ones they do not.
    renderCard({ integration: CONNECTED });
    expect(screen.getByText('view')).toBeInTheDocument();
  });

  it('shares one more when it is ticked', async () => {
    const user = userEvent.setup();
    renderCard({ integration: CONNECTED });

    await user.click(screen.getByRole('checkbox', { name: /public\.salaries/ }));

    expect(calls.shared[0].sort()).toEqual(['public.orders', 'public.salaries']);
  });

  it('unshares one when it is unticked', async () => {
    const user = userEvent.setup();
    renderCard({ integration: CONNECTED });

    await user.click(screen.getByRole('checkbox', { name: /public\.orders/ }));

    expect(calls.shared[0]).toEqual([]);
  });

  it('shows the columns on request', async () => {
    const user = userEvent.setup();
    renderCard({ integration: CONNECTED });

    await user.click(screen.getAllByText(/columns$/)[0]);
    expect(screen.getByText(/id integer, total numeric/)).toBeInTheDocument();
  });

  it('says when the account can see nothing', () => {
    state.schema = [];
    renderCard({ integration: CONNECTED });

    expect(screen.getByText(/cannot see any tables/i)).toBeInTheDocument();
  });
});

describe('trying a question', () => {
  beforeEach(() => {
    state.status = { connected: true, writable: false, allowedTables: ['public.orders'] };
    state.schema = SCHEMA;
  });

  it('shows the SQL it wrote', async () => {
    /*
     * The point of the box: somebody can satisfy themselves about what the
     * agent will really do before anybody else asks it anything.
     */
    state.tryResult = {
      ran: true,
      sql: 'SELECT count(*) FROM orders LIMIT 50',
      tables: ['orders'],
      rowCount: 1,
      tookMs: 12,
    };

    renderCard({ integration: CONNECTED });

    expect(screen.getByText('SELECT count(*) FROM orders LIMIT 50')).toBeInTheDocument();
    expect(screen.getByText(/Read orders — 1 row in 12 ms/)).toBeInTheDocument();
  });

  it('points at the log when nothing ran', () => {
    state.tryResult = { ran: false, reason: 'see the log' };
    renderCard({ integration: CONNECTED });

    expect(screen.getByText(/Nothing was run/i)).toBeInTheDocument();
  });

  it('sends the question', async () => {
    const user = userEvent.setup();
    renderCard({ integration: CONNECTED });

    await user.type(screen.getByPlaceholderText(/how many orders/i), 'How many orders?');
    await user.click(screen.getByRole('button', { name: /try it/i }));

    expect(calls.tried).toEqual(['How many orders?']);
  });

  it('will not try nothing', () => {
    renderCard({ integration: CONNECTED });
    expect(screen.getByRole('button', { name: /try it/i })).toBeDisabled();
  });
});

describe('the query log', () => {
  beforeEach(() => {
    state.status = { connected: true, writable: false, allowedTables: ['public.orders'] };
    state.schema = SCHEMA;
  });

  it('shows what ran, with the query', async () => {
    state.log = [
      {
        id: 'q1',
        question: 'How many orders?',
        sql: 'SELECT count(*) FROM orders LIMIT 50',
        tables: ['orders'],
        outcome: 'ran',
        rowCount: 1,
        durationMs: 12,
      },
    ];

    renderCard({ integration: CONNECTED });

    expect(screen.getByText('Ran')).toBeInTheDocument();
    expect(screen.getByText('How many orders?')).toBeInTheDocument();
    expect(screen.getByText(/1 row from orders in 12 ms/)).toBeInTheDocument();
  });

  it('shows a refusal and says why in plain words', async () => {
    /*
     * The refusals are the interesting entries. "table_not_allowed" is a key
     * for counting; a customer needs the sentence.
     */
    state.log = [
      {
        id: 'q2',
        question: 'What does everyone earn?',
        sql: 'SELECT * FROM salaries',
        tables: [],
        outcome: 'blocked',
        blockedReason: 'table_not_allowed',
      },
    ];

    renderCard({ integration: CONNECTED });

    expect(screen.getByText('Refused')).toBeInTheDocument();
    expect(screen.getByText(/read a table you have not shared/i)).toBeInTheDocument();
    // The SQL is shown, because without it the entry is an assertion nobody can
    // check.
    expect(screen.getByText('SELECT * FROM salaries')).toBeInTheDocument();
  });

  it('says when there is nothing yet', () => {
    renderCard({ integration: CONNECTED });
    expect(screen.getByText(/nothing yet/i)).toBeInTheDocument();
  });

  it('shows none of this before a connection exists', () => {
    renderCard({ integration: null });

    expect(screen.queryByText(/What the agent has read/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Tables the agent may read/i)).not.toBeInTheDocument();
  });
});
