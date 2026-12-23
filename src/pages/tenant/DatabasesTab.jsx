import { useState } from 'react';
import { AlertTriangle, ChevronLeft, ChevronRight, Database, Eye, Pencil, Plus, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';

import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader, StatTile } from '@/components/ui/Card.jsx';
import { DataTable } from '@/components/ui/DataTable.jsx';
import { Dialog } from '@/components/ui/Dialog.jsx';
import { Field, FormError } from '@/components/ui/Field.jsx';
import { Select } from '@/components/ui/Select.jsx';
import { useConfirm, useToast } from '@/components/ui/feedback.jsx';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import { useAgentChoice } from '@/lib/api/answers.js';
import {
  useConnectDatabase,
  useKnowledgeDatabases,
  useRemoveDatabase,
  useSyncDatabase,
  useTableRows,
  useTestDatabase,
  useUpdateDatabase,
} from '@/lib/api/knowledge-databases.js';
import { formatDateTime, formatEnum } from '@/lib/format.js';
import { useCan } from '@/lib/permissions.js';

/**
 * Databases (2026-12-22): the agent learns the tables of the customer's own
 * databases — PostgreSQL, MySQL or MongoDB, directly or through an SSH tunnel —
 * read-only, and keeps learning them on a schedule. Run like a cloud console's
 * database service: a list with status, a connect panel, and the data itself.
 */

const ENGINES = {
  postgres: { label: 'PostgreSQL', port: 5432 },
  mysql: { label: 'MySQL / MariaDB', port: 3306 },
  mongodb: { label: 'MongoDB', port: 27017 },
};
const INTERVALS = [
  { value: 'manual', label: 'Only when I sync' },
  { value: 'hourly', label: 'Every hour' },
  { value: 'every6h', label: 'Every 6 hours' },
  { value: 'daily', label: 'Every day' },
];
const STATUS = {
  CONNECTED: { label: 'Connected', tone: 'success' },
  SYNCING: { label: 'Learning', tone: 'info' },
  ERROR: { label: 'Cannot connect', tone: 'danger' },
};
const TABLE_STATUS = {
  INDEXED: { label: 'Learned', tone: 'success' },
  FAILED: { label: 'Failed', tone: 'danger' },
};

const number = (value) => (value === null || value === undefined ? '—' : Number(value).toLocaleString('en-IN'));

export function DatabasesTab() {
  const { agentId, agents, isPending: agentsPending } = useAgentChoice();
  const can = useCan();
  const databases = useKnowledgeDatabases(agentId);
  const [editing, setEditing] = useState(null);
  const [viewing, setViewing] = useState(null);
  const list = databases.data ?? [];
  const mayAdd = can('knowledge:add');

  if (agentsPending) return <SkeletonRows rows={4} />;
  if (agents.length === 0) {
    return <EmptyState icon={Database} title="No agent to train yet" description="Create an AI on My AI Agents first." />;
  }

  const totals = list.reduce(
    (sum, database) => ({
      tables: sum.tables + database.totals.enabled,
      learned: sum.learned + database.totals.learned,
      rows: sum.rows + database.totals.rowsLearned,
      problems: sum.problems + (database.status === 'ERROR' || database.totals.failed > 0 ? 1 : 0),
    }),
    { tables: 0, learned: 0, rows: 0, problems: 0 },
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1 basis-80">
          <h2 className="text-xl font-semibold text-ink">Databases</h2>
          <p className="mt-1 max-w-3xl text-sm text-ink-muted">
            Connect your own databases and this AI learns every table you choose — and keeps learning it as the data
            changes. Read-only: nothing is ever written, and columns holding passwords, tokens or keys are left out.
          </p>
        </div>
        {mayAdd ? (
          <Button onClick={() => setEditing('new')}>
            <Plus className="size-4" aria-hidden="true" />
            Connect database
          </Button>
        ) : null}
      </div>

      {list.length > 0 ? (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <StatTile label="Databases" value={list.length} />
          <StatTile label="Tables learned" value={`${totals.learned} / ${totals.tables}`} />
          <StatTile label="Rows learned" value={number(totals.rows)} />
          <StatTile label="Need attention" value={totals.problems} tone={totals.problems ? 'negative' : 'default'} />
        </div>
      ) : null}

      <Card>
        <DataTable
          caption="Connected databases"
          rows={list}
          rowKey={(row) => row.id}
          loading={databases.isPending}
          error={databases.data ? null : databases.error}
          onRetry={databases.refetch}
          empty={{
            title: 'No database connected',
            description: 'Connect PostgreSQL, MySQL or MongoDB — directly, or through an SSH tunnel to your server.',
            action: mayAdd ? <Button onClick={() => setEditing('new')}>Connect database</Button> : undefined,
          }}
          columns={[
            {
              key: 'name',
              header: 'Database',
              sortValue: (row) => row.name.toLowerCase(),
              render: (row) => (
                <span>
                  <span className="flex flex-wrap items-center gap-1.5 font-medium">
                    {row.name}
                    <Badge tone="neutral">{ENGINES[row.engine]?.label ?? row.engine}</Badge>
                    {row.ssh ? <Badge tone="info">SSH</Badge> : null}
                  </span>
                  <span className="block text-xs text-ink-muted">
                    {row.host}
                    {row.port ? `:${row.port}` : ''} / {row.database}
                  </span>
                </span>
              ),
            },
            {
              key: 'status',
              header: 'Status',
              render: (row) => (
                <span className="space-y-0.5">
                  <Badge tone={STATUS[row.status]?.tone}>{STATUS[row.status]?.label ?? formatEnum(row.status)}</Badge>
                  {row.writable ? (
                    <span className="flex items-center gap-1 text-xs text-ink-muted">
                      <AlertTriangle className="size-3 text-warning" aria-hidden="true" />
                      Account can write
                    </span>
                  ) : null}
                </span>
              ),
            },
            {
              key: 'tables',
              header: 'Tables learned',
              align: 'right',
              render: (row) => `${row.totals.learned} / ${row.totals.enabled}`,
            },
            { key: 'rows', header: 'Rows learned', align: 'right', render: (row) => number(row.totals.rowsLearned) },
            {
              key: 'synced',
              header: 'Last synced',
              render: (row) => (
                <span className="text-ink-muted">
                  {formatDateTime(row.lastSyncedAt)}
                  <span className="block text-xs">{INTERVALS.find((entry) => entry.value === row.interval)?.label}</span>
                </span>
              ),
            },
            {
              key: 'actions',
              header: <span className="sr-only">Actions</span>,
              align: 'right',
              render: (row) => <RowActions database={row} onView={() => setViewing(row.id)} onEdit={() => setEditing(row)} />,
            },
          ]}
        />
      </Card>

      {list.some((row) => row.status === 'ERROR') ? (
        <div role="alert" className="space-y-1 rounded-lg border border-danger/30 bg-danger-soft p-3 text-sm text-danger">
          {list
            .filter((row) => row.status === 'ERROR')
            .map((row) => (
              <p key={row.id}>
                <strong>{row.name}:</strong> {row.lastError}
              </p>
            ))}
        </div>
      ) : null}

      <ReadOnlyHelp />

      {editing ? (
        <ConnectPanel agentId={agentId} database={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />
      ) : null}
      {viewing ? (
        <DataPanel database={list.find((row) => row.id === viewing)} onClose={() => setViewing(null)} />
      ) : null}
    </div>
  );
}

function RowActions({ database, onView, onEdit }) {
  const can = useCan();
  const toast = useToast();
  const confirm = useConfirm();
  const sync = useSyncDatabase();
  const remove = useRemoveDatabase();
  const run = async (action, done) => {
    try {
      await action();
      toast.success(done);
    } catch (error) {
      toast.error(error.message, { error });
    }
  };
  return (
    <span className="inline-flex gap-1">
      <Button size="sm" variant="secondary" onClick={onView}>
        <Eye className="size-4" aria-hidden="true" />
        View data
        <span className="sr-only"> of {database.name}</span>
      </Button>
      {can('knowledge:add') ? (
        <>
          <Button size="sm" variant="ghost" aria-label={`Sync ${database.name} now`} disabled={sync.isPending} onClick={() => run(() => sync.mutateAsync(database.id), 'Syncing — the tables are being read again')}>
            <RefreshCw className="size-4" aria-hidden="true" />
          </Button>
          <Button size="sm" variant="ghost" aria-label={`Edit ${database.name}`} onClick={onEdit}>
            <Pencil className="size-4" aria-hidden="true" />
          </Button>
        </>
      ) : null}
      {can('knowledge:delete') ? (
        <Button
          size="sm"
          variant="ghost"
          aria-label={`Remove ${database.name}`}
          onClick={async () => {
            const ok = await confirm({
              title: `Remove ${database.name}?`,
              description: 'The AI forgets everything it learned from this database. The database itself is not touched.',
              confirmLabel: 'Remove',
              destructive: true,
            });
            if (ok) await run(() => remove.mutateAsync(database.id), 'Removed');
          }}
        >
          <Trash2 className="size-4" aria-hidden="true" />
        </Button>
      ) : null}
    </span>
  );
}

function blankForm(database) {
  return {
    engine: database?.engine ?? 'postgres',
    name: database?.name ?? '',
    host: database?.host ?? '',
    port: database?.port ? String(database.port) : '',
    database: database?.database ?? '',
    username: database?.username ?? '',
    password: '',
    // off | verify | noverify
    tls: !database?.ssl ? 'off' : database.sslVerify === false ? 'noverify' : 'verify',
    sslCa: '',
    authSource: database?.authSource ?? '',
    useSsh: Boolean(database?.ssh),
    sshHost: database?.ssh?.host ?? '',
    sshPort: database?.ssh?.port ? String(database.ssh.port) : '22',
    sshUser: database?.ssh?.user ?? '',
    sshAuth: database?.ssh?.usesKey === false ? 'password' : 'key',
    sshPassword: '',
    sshPrivateKey: '',
    sshPassphrase: '',
    rowLimit: String(database?.rowLimit ?? 2000),
    interval: database?.interval ?? 'daily',
  };
}

/** The form's connection fields as the API takes them; blanks are left out. */
function connectionOf(form, editing) {
  const body = {
    engine: form.engine,
    host: form.host.trim(),
    port: form.port ? Number(form.port) : null,
    database: form.database.trim(),
    username: form.username.trim(),
    ssl: form.tls !== 'off',
    sslVerify: form.tls !== 'noverify',
    ...(form.tls === 'verify' && form.sslCa.trim() ? { sslCa: form.sslCa.trim() } : {}),
    authSource: form.engine === 'mongodb' && form.authSource.trim() ? form.authSource.trim() : null,
    ssh: form.useSsh
      ? {
          host: form.sshHost.trim(),
          port: Number(form.sshPort) || 22,
          user: form.sshUser.trim(),
          ...(form.sshAuth === 'password' && form.sshPassword ? { password: form.sshPassword } : {}),
          ...(form.sshAuth === 'key' && form.sshPrivateKey ? { privateKey: form.sshPrivateKey } : {}),
          ...(form.sshAuth === 'key' && form.sshPassphrase ? { passphrase: form.sshPassphrase } : {}),
        }
      : null,
  };
  if (form.password || !editing) body.password = form.password;
  return body;
}

function ConnectPanel({ agentId, database, onClose }) {
  const toast = useToast();
  const test = useTestDatabase(agentId);
  const connect = useConnectDatabase(agentId);
  const update = useUpdateDatabase();
  const [form, setForm] = useState(() => blankForm(database));
  const [chosen, setChosen] = useState(() => new Set((database?.tables ?? []).filter((table) => table.enabled).map((table) => table.key)));
  const [tested, setTested] = useState(database ? { tables: database.tables, check: { writable: database.writable, serverVersion: database.serverVersion } } : null);
  const saving = database ? update : connect;
  const set = (key) => (event) => setForm({ ...form, [key]: event.target.type === 'checkbox' ? event.target.checked : event.target.value });
  const bind = (key) => ({ value: form[key], onChange: set(key) });
  const keyOf = (table) => (table.schema ? `${table.schema}.${table.name}` : table.name);

  async function runTest() {
    try {
      const result = await test.mutateAsync({ ...connectionOf(form, Boolean(database)), ...(database ? { databaseId: database.id } : {}) });
      setTested(result);
      // New tables start chosen; ones switched off stay off.
      // New tables start chosen, unless they look like logs or system tables; ones switched off stay off.
      const fresh = result.tables.filter((table) => !table.system);
      setChosen((before) =>
        database
          ? new Set([...before, ...fresh.map(keyOf).filter((key) => !database.tables.some((table) => table.key === key))])
          : new Set(fresh.map(keyOf)),
      );
    } catch {
      setTested(null);
    }
  }

  async function save(event) {
    event.preventDefault();
    const settings = {
      name: form.name.trim() || undefined,
      rowLimit: Number(form.rowLimit) || 2000,
      interval: form.interval,
      tables: [...chosen],
    };
    try {
      if (database) {
        // Only the connection itself, never the schedule or the tables: those need no new connection.
        const fields = ['engine', 'host', 'port', 'database', 'username', 'tls', 'authSource', 'useSsh', 'sshHost', 'sshPort', 'sshUser', 'sshAuth'];
        const before = blankForm(database);
        const connectionChanged =
          fields.some((field) => before[field] !== form[field]) || Boolean(form.sslCa.trim() || form.sshPassword || form.sshPrivateKey || form.sshPassphrase);
        await update.mutateAsync({ id: database.id, ...settings, name: settings.name ?? database.name, ...(connectionChanged || form.password ? connectionOf(form, true) : {}) });
      } else {
        await connect.mutateAsync({ ...connectionOf(form, false), ...settings });
      }
      toast.success(database ? 'Saved — learning the tables again' : 'Connected — the AI is learning the tables');
      onClose();
    } catch {
      /* shown in the panel */
    }
  }

  const engine = ENGINES[form.engine];
  return (
    <Dialog open onClose={onClose} side="right" size="lg" title={database ? `Edit ${database.name}` : 'Connect a database'} description="Read-only. Test the connection, choose the tables, and the AI learns them.">
      <form onSubmit={save} className="space-y-5 pb-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Database type"
            options={Object.entries(ENGINES).map(([value, spec]) => ({ value, label: spec.label }))}
            {...bind('engine')}
          />
          <Field label="Name (optional)" placeholder="Shop database" maxLength={80} {...bind('name')} />
          <Field label="Host" required placeholder="db.example.com" hint={form.useSsh ? 'As seen from the SSH server — often localhost.' : 'Without http:// or a path.'} {...bind('host')} />
          <Field label="Port" type="number" placeholder={String(engine.port)} {...bind('port')} />
          <Field label="Database name" required {...bind('database')} />
          <Field label="Username" autoComplete="off" {...bind('username')} />
          <Field
            label="Password"
            type="password"
            autoComplete="new-password"
            placeholder={database?.hasPassword ? 'Leave blank to keep the saved one' : ''}
            hint="Stored encrypted, never shown again."
            {...bind('password')}
          />
          {form.engine === 'mongodb' ? <Field label="Auth database" placeholder="admin" hint="Where the user is defined. Blank: the database above." {...bind('authSource')} /> : null}
        </div>
        <div className="space-y-3">
          <Select
            label="TLS / SSL"
            options={[
              { value: 'off', label: 'Off — not encrypted' },
              { value: 'verify', label: 'On — verify the certificate (recommended)' },
              { value: 'noverify', label: 'On — encrypt, don’t verify the certificate' },
            ]}
            hint={
              form.tls === 'noverify'
                ? 'For a server with a self-signed certificate. The data is encrypted, but the server’s identity is not checked — pasting its CA certificate is safer.'
                : form.tls === 'off'
                  ? 'The password and data travel unencrypted. Use this only inside a private network or an SSH tunnel.'
                  : undefined
            }
            {...bind('tls')}
          />
          {form.tls === 'verify' ? (
            <div>
              <label htmlFor="database-ssl-ca" className="block text-sm font-medium text-ink">
                CA certificate (optional)
              </label>
              <textarea
                id="database-ssl-ca"
                rows={3}
                value={form.sslCa}
                onChange={set('sslCa')}
                aria-describedby="database-ssl-ca-hint"
                placeholder={database?.hasSslCa ? 'Leave blank to keep the saved certificate' : '-----BEGIN CERTIFICATE-----'}
                className="mt-1.5 block w-full rounded-lg border border-line-strong bg-surface-raised px-3 py-2 font-mono text-xs text-ink focus:outline-none focus:ring-2 focus:ring-brand-500/40"
              />
              <p id="database-ssl-ca-hint" className="mt-1.5 text-sm text-ink-muted">
                For a self-signed server: its CA certificate (often ca.pem or ca-cert.pem from your host). It is then fully verified.
              </p>
            </div>
          ) : null}
        </div>

        <fieldset className="space-y-3 rounded-lg border border-line p-4">
          <legend className="px-1 text-sm font-medium text-ink">SSH tunnel</legend>
          <label className="flex items-center gap-2 text-sm text-ink">
            <input type="checkbox" checked={form.useSsh} onChange={set('useSsh')} className="size-4 accent-brand-600" />
            Connect through my server over SSH
          </label>
          <p className="text-xs text-ink-muted">
            For a database that is not on the internet. Only one port is forwarded to the database — no shell is opened,
            nothing is run on your server. The server’s key is remembered and a changed key is refused.
          </p>
          {form.useSsh ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="SSH host" required placeholder="server.example.com" {...bind('sshHost')} />
              <Field label="SSH port" type="number" {...bind('sshPort')} />
              <Field label="SSH user" required {...bind('sshUser')} />
              <Select
                label="Sign in with"
                options={[
                  { value: 'key', label: 'Private key' },
                  { value: 'password', label: 'Password' },
                ]}
                {...bind('sshAuth')}
              />
              {form.sshAuth === 'password' ? (
                <Field label="SSH password" type="password" autoComplete="new-password" placeholder={database?.ssh ? 'Leave blank to keep' : ''} {...bind('sshPassword')} />
              ) : (
                <>
                  <label className="block sm:col-span-2">
                    <span className="block text-sm font-medium text-ink">Private key</span>
                    <textarea
                      rows={4}
                      value={form.sshPrivateKey}
                      onChange={set('sshPrivateKey')}
                      placeholder={database?.ssh ? 'Leave blank to keep the saved key' : '-----BEGIN OPENSSH PRIVATE KEY-----'}
                      className="mt-1.5 block w-full rounded-lg border border-line-strong bg-surface-raised px-3 py-2 font-mono text-xs text-ink focus:outline-none focus:ring-2 focus:ring-brand-500/40"
                    />
                  </label>
                  <Field label="Key passphrase (if any)" type="password" autoComplete="new-password" {...bind('sshPassphrase')} />
                </>
              )}
            </div>
          ) : null}
        </fieldset>

        <div className="flex flex-wrap items-center gap-3">
          <Button variant="secondary" onClick={runTest} disabled={test.isPending || !form.host || !form.database}>
            {test.isPending ? 'Connecting…' : 'Test connection'}
          </Button>
          {tested?.check?.serverVersion ? <span className="text-sm text-ink-muted">{tested.check.serverVersion}</span> : null}
        </div>
        <FormError>{test.error?.message}</FormError>

        {tested ? (
          <TablePicker tables={tested.tables} writable={tested.check?.writable} chosen={chosen} setChosen={setChosen} keyOf={keyOf} />
        ) : null}

        {tested ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Rows to learn per table" type="number" min="10" max="10000" hint="Up to 10,000. The first rows of each table, in order." {...bind('rowLimit')} />
            <Select label="Learn the changes" options={INTERVALS} {...bind('interval')} />
          </div>
        ) : null}

        <FormError>{saving.error?.message}</FormError>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={!tested || chosen.size === 0 || saving.isPending}>
            {saving.isPending ? 'Saving…' : database ? 'Save and learn' : tested
                  ? `Connect and learn ${chosen.size} ${chosen.size === 1 ? 'table' : 'tables'}`
                  : 'Connect and learn'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function TablePicker({ tables, writable, chosen, setChosen, keyOf }) {
  const all = tables.map(keyOf);
  const toggle = (key) => setChosen((before) => {
    const next = new Set(before);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    return next;
  });
  return (
    <div className="space-y-3">
      {writable ? (
        <p role="alert" className="flex gap-2 rounded-lg border border-warning/40 bg-warning-soft p-3 text-sm text-ink">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          This account can change data. We only ever read, but a read-only account is safer — see the note below the list.
        </p>
      ) : (
        <p className="flex items-center gap-2 text-sm text-success">
          <ShieldCheck className="size-4" aria-hidden="true" />
          Read-only account
        </p>
      )}
      <p className="text-xs text-ink-muted">
        Tables that look like logs, sessions, tokens or queues start unticked: they rarely answer a customer’s question
        and use up the AI’s learning allowance.
      </p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-ink">
          {tables.length} {tables.length === 1 ? 'table' : 'tables'} found · {chosen.size} chosen
        </p>
        <span className="flex gap-1">
          {tables.some((table) => table.system && chosen.has(keyOf(table))) ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setChosen(new Set([...chosen].filter((key) => !tables.find((table) => keyOf(table) === key)?.system)))}
            >
              Leave out logs and system tables
            </Button>
          ) : null}
          <Button size="sm" variant="ghost" onClick={() => setChosen(chosen.size === all.length ? new Set() : new Set(all))}>
            {chosen.size === all.length ? 'Choose none' : 'Choose all'}
          </Button>
        </span>
      </div>
      <ul className="max-h-72 divide-y divide-line overflow-y-auto rounded-lg border border-line">
        {tables.map((table) => {
          const key = keyOf(table);
          const hidden = table.columns.filter((column) => column.hidden).map((column) => column.name);
          return (
            <li key={key} className="flex items-start gap-3 px-3 py-2 text-sm">
              <input
                type="checkbox"
                aria-label={`Learn ${key}`}
                checked={chosen.has(key)}
                onChange={() => toggle(key)}
                className="mt-0.5 size-4 accent-brand-600"
              />
              <span className="min-w-0 flex-1">
                <span className="font-medium text-ink">{key}</span>{' '}
                {table.system ? <Badge tone="neutral">log / system</Badge> : null}{' '}
                <span className="text-xs text-ink-muted">
                  {table.kind} · {number(table.rowCount)} rows · {table.columns.length} fields
                </span>
                {hidden.length ? <span className="block text-xs text-ink-muted">Left out (secrets): {hidden.join(', ')}</span> : null}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function DataPanel({ database, onClose }) {
  const [table, setTable] = useState(null);
  if (!database) return null;
  return (
    <Dialog open onClose={onClose} side="right" size="lg" title={table ? table.key : database.name} description={table ? `${database.name} · live data, read-only` : `${database.totals.learned} of ${database.totals.enabled} tables learned · ${number(database.totals.rowsLearned)} rows`}>
      {table ? (
        <TableData database={database} table={table} onBack={() => setTable(null)} />
      ) : (
        <ul className="divide-y divide-line rounded-lg border border-line pb-0">
          {database.tables.map((entry) => {
            const state = entry.learned ? TABLE_STATUS[entry.learned.status] ?? { label: 'Learning', tone: 'info' } : null;
            return (
              <li key={entry.key}>
                <button type="button" onClick={() => setTable(entry)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm hover:bg-surface-sunken">
                  <Database className="size-4 shrink-0 text-ink-subtle" aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium text-ink">{entry.key}</span>
                    <span className="block text-xs text-ink-muted">
                      {entry.kind} · {number(entry.rowCount)} rows in the database
                      {entry.learned?.rows !== null && entry.learned?.rows !== undefined ? ` · ${number(entry.learned.rows)} learned` : ''}
                      {entry.learned?.syncedAt ? ` · ${formatDateTime(entry.learned.syncedAt)}` : ''}
                    </span>
                    {entry.learned?.status === 'FAILED' ? <span className="block text-xs text-danger">{entry.learned.statusMessage}</span> : null}
                  </span>
                  {entry.enabled ? (
                    state ? <Badge tone={state.tone}>{state.label}</Badge> : <Badge tone="info">Queued</Badge>
                  ) : (
                    <Badge tone="neutral">Not learned</Badge>
                  )}
                  <ChevronRight className="size-4 text-ink-subtle" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Dialog>
  );
}

const PAGE = 50;

function TableData({ database, table, onBack }) {
  const [offset, setOffset] = useState(0);
  const rows = useTableRows(database.id, table.key, offset, PAGE);
  const result = rows.data;
  return (
    <div className="space-y-3 pb-5">
      <Button size="sm" variant="ghost" onClick={onBack}>
        <ChevronLeft className="size-4" aria-hidden="true" />
        All tables
      </Button>
      {result?.hiddenColumns?.length ? (
        <p className="text-xs text-ink-muted">Not shown and not learned (secrets): {result.hiddenColumns.join(', ')}</p>
      ) : null}
      {rows.isPending ? <SkeletonRows rows={5} /> : null}
      {rows.error && !result ? <ErrorState error={rows.error} onRetry={rows.refetch} /> : null}
      {result ? (
        result.rows.length === 0 ? (
          <EmptyState icon={Database} title={offset ? 'No more rows' : 'This table is empty'} />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-line">
            <table className="w-full min-w-max text-left text-xs">
              <caption className="sr-only">Rows of {table.key}</caption>
              <thead className="bg-surface-sunken text-ink">
                <tr>
                  {result.columns.map((column) => (
                    <th key={column} scope="col" className="px-2.5 py-2 font-semibold">
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {result.rows.map((row, index) => (
                  <tr key={`${offset}-${index}`} className="align-top">
                    {result.columns.map((column) => (
                      <td key={column} className="max-w-72 truncate px-2.5 py-1.5 text-ink" title={row[column] ?? ''}>
                        {row[column] ?? <span className="text-ink-subtle">null</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : null}
      <div className="flex items-center justify-between text-xs text-ink-muted">
        <span>
          {result?.rows.length ? `Rows ${number(offset + 1)}–${number(offset + result.rows.length)}` : ''}
          {table.rowCount !== null && table.rowCount !== undefined ? ` of ${number(table.rowCount)}` : ''}
        </span>
        <span className="flex gap-2">
          <Button size="sm" variant="secondary" disabled={offset === 0 || rows.isFetching} onClick={() => setOffset(Math.max(0, offset - PAGE))}>
            Previous
          </Button>
          <Button size="sm" variant="secondary" disabled={(result?.rows.length ?? 0) < PAGE || rows.isFetching} onClick={() => setOffset(offset + PAGE)}>
            Next
          </Button>
        </span>
      </div>
    </div>
  );
}

function ReadOnlyHelp() {
  return (
    <Card>
      <CardHeader title="A read-only account" description="Give the AI an account that can only read. The commands, for each database:" />
      <CardBody className="grid gap-4 text-xs lg:grid-cols-3">
        {[
          ['PostgreSQL', "CREATE ROLE ai_reader LOGIN PASSWORD '…';\nGRANT USAGE ON SCHEMA public TO ai_reader;\nGRANT SELECT ON ALL TABLES IN SCHEMA public TO ai_reader;"],
          ['MySQL / MariaDB', "CREATE USER 'ai_reader'@'%' IDENTIFIED BY '…';\nGRANT SELECT ON shop.* TO 'ai_reader'@'%';"],
          ['MongoDB', 'db.createUser({\n  user: "ai_reader", pwd: "…",\n  roles: [{ role: "read", db: "shop" }]\n})'],
        ].map(([title, code]) => (
          <div key={title} className="min-w-0">
            <p className="mb-1 font-medium text-ink">{title}</p>
            <pre className="overflow-x-auto rounded-lg bg-surface-sunken p-3 font-mono text-ink">{code}</pre>
          </div>
        ))}
      </CardBody>
    </Card>
  );
}
