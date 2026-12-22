import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { FeedbackProvider } from '@/components/ui/feedback.jsx';
import { a11yViolations } from './a11y.js';

/** The Databases tab (2026-12-22): connect, choose tables, watch them learned, look at the data. */

vi.mock('@/lib/permissions.js', async (original) => ({ ...(await original()), useCan: () => () => true }));
vi.mock('@/lib/api/answers.js', () => ({
  useAgentChoice: () => ({ agentId: 'a1', agents: [{ id: 'a1', name: 'Shop AI' }], isPending: false }),
}));

const server = vi.hoisted(() => ({ databases: [], sent: [] }));

const TABLES = [
  {
    schema: 'public',
    name: 'customers',
    kind: 'table',
    rowCount: 3,
    columns: [
      { name: 'id', type: 'integer', hidden: false },
      { name: 'name', type: 'text', hidden: false },
      { name: 'password_hash', type: 'text', hidden: true },
    ],
  },
  { schema: 'public', name: 'products', kind: 'table', rowCount: 120, columns: [{ name: 'sku', type: 'text', hidden: false }] },
  { schema: 'public', name: 'admin_audit_log', kind: 'table', rowCount: 9000, system: true, columns: [{ name: 'id', type: 'int', hidden: false }] },
];
const SHOP = {
  id: 'd1',
  name: 'Shop',
  engine: 'postgres',
  host: 'db.example.com',
  port: 5432,
  database: 'shop',
  username: 'reader',
  hasPassword: true,
  ssl: false,
  ssh: { host: 'server.example.com', port: 22, user: 'deploy', hostKey: 'SHA256:abc', usesKey: true },
  status: 'CONNECTED',
  writable: false,
  rowLimit: 2000,
  interval: 'daily',
  lastSyncedAt: '2026-12-22T10:00:00Z',
  tables: [
    { ...TABLES[0], key: 'public.customers', enabled: true, learned: { status: 'INDEXED', rows: 3, passages: 2, syncedAt: '2026-12-22T10:00:00Z' } },
    { ...TABLES[1], key: 'public.products', enabled: true, learned: { status: 'PARSING', rows: null } },
  ],
  totals: { tables: 2, enabled: 2, learned: 1, failed: 0, rowsInDatabase: 123, rowsLearned: 3 },
};

vi.mock('@/lib/api-client.js', () => ({
  api: {
    get: vi.fn(async (path, options) => {
      if (path === '/knowledge-databases/agents/a1') return { data: server.databases };
      if (path === '/knowledge-databases/d1/rows') {
        return {
          data: {
            columns: ['id', 'name'],
            hiddenColumns: ['password_hash'],
            rows: [{ id: '1', name: options.query.offset ? 'Ravi Shah' : 'Meera Nair' }],
            offset: options.query.offset,
          },
        };
      }
      return { data: [] };
    }),
    post: vi.fn(async (path, body) => {
      server.sent.push({ path, body });
      if (path.endsWith('/test')) return { data: { check: { writable: true, serverVersion: 'PostgreSQL 16' }, tables: TABLES } };
      return { data: SHOP };
    }),
    patch: vi.fn(async (path, body) => {
      server.sent.push({ path, body });
      return { data: SHOP };
    }),
    delete: vi.fn(async () => ({ data: {} })),
  },
}));

const { DatabasesTab } = await import('@/pages/tenant/DatabasesTab.jsx');

function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <FeedbackProvider>
        <MemoryRouter>
          <DatabasesTab />
        </MemoryRouter>
      </FeedbackProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  server.databases = [];
  server.sent = [];
});

describe('Databases', () => {
  it('connects through SSH: tests first, shows what it found, sends no blank secrets', async () => {
    const user = userEvent.setup();
    mount();
    await user.click((await screen.findAllByRole('button', { name: 'Connect database' }))[0]);
    const panel = screen.getByRole('dialog');
    await user.type(within(panel).getByLabelText('Host'), 'localhost');
    await user.type(within(panel).getByLabelText('Database name'), 'shop');
    await user.type(within(panel).getByLabelText('Username'), 'reader');
    await user.type(within(panel).getByLabelText('Password'), 'pw');
    await user.click(within(panel).getByLabelText('Connect through my server over SSH'));
    await user.type(within(panel).getByLabelText('SSH host'), 'server.example.com');
    await user.type(within(panel).getByLabelText('SSH user'), 'deploy');
    await user.type(within(panel).getByLabelText('Private key'), 'KEY');

    expect(within(panel).getByRole('button', { name: /Connect and learn/ })).toBeDisabled();
    await user.click(within(panel).getByRole('button', { name: 'Test connection' }));
    expect(await within(panel).findByText(/This account can change data/)).toBeInTheDocument();
    expect(within(panel).getByText('Left out (secrets): password_hash')).toBeInTheDocument();
    // A log table is offered, but starts unticked.
    expect(within(panel).getByRole('checkbox', { name: 'Learn public.admin_audit_log' })).not.toBeChecked();
    expect(await a11yViolations(panel)).toEqual([]);

    await user.click(within(panel).getByRole('checkbox', { name: 'Learn public.products' }));
    await user.click(within(panel).getByRole('button', { name: 'Connect and learn 1 table' }));
    await waitFor(() => expect(server.sent).toHaveLength(2));
    const created = server.sent[1];
    expect(created.path).toBe('/knowledge-databases/agents/a1');
    expect(created.body).toMatchObject({
      engine: 'postgres',
      host: 'localhost',
      database: 'shop',
      password: 'pw',
      tables: ['public.customers'],
      ssh: { host: 'server.example.com', port: 22, user: 'deploy', privateKey: 'KEY' },
    });
    expect(created.body.ssh).not.toHaveProperty('password');
    expect(created.body).toMatchObject({ ssl: false, sslVerify: true });
  });

  it('connects to a server with a self-signed certificate, verified against its CA', async () => {
    const user = userEvent.setup();
    mount();
    await user.click((await screen.findAllByRole('button', { name: 'Connect database' }))[0]);
    const panel = screen.getByRole('dialog');
    await user.selectOptions(within(panel).getByLabelText('Database type'), 'mysql');
    await user.type(within(panel).getByLabelText('Host'), '37.0.0.1');
    await user.type(within(panel).getByLabelText('Database name'), 'shop');
    await user.selectOptions(within(panel).getByLabelText('TLS / SSL'), 'verify');
    await user.type(within(panel).getByLabelText('CA certificate (optional)'), '-----BEGIN CERTIFICATE-----x');
    await user.click(within(panel).getByRole('button', { name: 'Test connection' }));
    await waitFor(() => expect(server.sent).toHaveLength(1));
    expect(server.sent[0].body).toMatchObject({ engine: 'mysql', ssl: true, sslVerify: true, sslCa: '-----BEGIN CERTIFICATE-----x' });

    await user.selectOptions(within(panel).getByLabelText('TLS / SSL'), 'noverify');
    expect(within(panel).getByText(/server’s identity is not checked/)).toBeInTheDocument();
    expect(within(panel).queryByLabelText('CA certificate (optional)')).toBeNull();
    await user.click(within(panel).getByRole('button', { name: 'Test connection' }));
    await waitFor(() => expect(server.sent).toHaveLength(2));
    expect(server.sent[1].body).toMatchObject({ ssl: true, sslVerify: false });
    expect(server.sent[1].body).not.toHaveProperty('sslCa');
  });

  it('lists each database with its state, and shows a table’s data page by page', async () => {
    server.databases = [SHOP];
    const user = userEvent.setup();
    const { container } = mount();
    expect(await screen.findByText('Shop')).toBeInTheDocument();
    expect(screen.getByText('SSH')).toBeInTheDocument();
    expect(screen.getByText('1 / 2', { selector: 'p' })).toBeInTheDocument();
    expect(await a11yViolations(container)).toEqual([]);

    await user.click(screen.getByRole('button', { name: 'View data of Shop' }));
    const panel = screen.getByRole('dialog');
    expect(within(panel).getByText('Learned')).toBeInTheDocument();
    expect(within(panel).getByText('Learning')).toBeInTheDocument();
    await user.click(within(panel).getByRole('button', { name: /public\.customers/ }));
    expect(await within(panel).findByText('Meera Nair')).toBeInTheDocument();
    expect(within(panel).getByText(/Not shown and not learned \(secrets\): password_hash/)).toBeInTheDocument();
  });

  it('edits without asking for the password again', async () => {
    server.databases = [SHOP];
    const user = userEvent.setup();
    mount();
    await user.click(await screen.findByRole('button', { name: 'Edit Shop' }));
    const panel = screen.getByRole('dialog');
    expect(within(panel).getByLabelText('Password')).toHaveAttribute('placeholder', 'Leave blank to keep the saved one');
    await user.selectOptions(within(panel).getByLabelText('Learn the changes'), 'hourly');
    await user.click(within(panel).getByRole('button', { name: 'Save and learn' }));
    await waitFor(() => expect(server.sent).toHaveLength(1));
    expect(server.sent[0]).toMatchObject({ path: '/knowledge-databases/d1', body: { interval: 'hourly', tables: ['public.customers', 'public.products'] } });
    // A new schedule is not a new connection: nothing about the connection is sent.
    for (const field of ['password', 'host', 'ssh', 'engine']) expect(server.sent[0].body).not.toHaveProperty(field);
  });
});
