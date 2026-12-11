import { useState } from 'react';
import { AlertTriangle, Play, Plug, RefreshCw, ShieldCheck, Unplug } from 'lucide-react';

import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '@/components/ui/Card.jsx';
import { Field, FormError } from '@/components/ui/Field.jsx';
import {
  useCheckIntegration,
  useConnectIntegration,
  useDatabaseSchema,
  useDatabaseStatus,
  useDisconnectIntegration,
  useQueryLog,
  useShareTables,
  useTryQuestion,
} from '@/lib/api/integrations.js';
import { useCan } from '@/lib/permissions.js';

/**
 * Connecting a customer's own database (module 24.07).
 *
 * ## The screen's job is to make the promise checkable
 *
 * A customer is being asked to point a language model at their production
 * database. Telling them it is safe is worth nothing; showing them is worth
 * everything. So this screen leads with what is actually enforced, warns
 * loudly when their account can write, makes sharing a table an explicit act
 * per table, and puts the query log — including every refusal — on the same
 * page.
 *
 * The "try a question" box is the important one. It runs the whole thing and
 * shows the SQL that was generated, so somebody can satisfy themselves about
 * what the agent will really do before anybody else asks it anything.
 */

export function DatabaseCard({ integration, agents }) {
  // Phase 40.6: connecting and sharing tables need integrations:manage.
  const mayManage = useCan()('integrations:manage');
  const status = useDatabaseStatus();
  const connect = useConnectIntegration();
  const check = useCheckIntegration();
  const disconnect = useDisconnectIntegration();

  const stored = integration?.credentials ?? {};
  const live = status.data ?? {};
  const connected = integration?.status === 'CONNECTED';

  const [form, setForm] = useState({
    agentId: integration?.agent?.id ?? agents[0]?.id ?? '',
    engine: stored.engine ?? 'postgres',
    host: stored.host ?? '',
    port: stored.port ?? '5432',
    database: stored.database ?? '',
    user: stored.user ?? '',
    password: '',
    // 2026-12-11: through an SSH tunnel, for a database that is not on the internet.
    sshEnabled: Boolean(stored.sshHost),
    sshHost: stored.sshHost ?? '',
    sshPort: stored.sshPort ?? '22',
    sshUser: stored.sshUser ?? '',
    sshPrivateKey: '',
    sshPassword: '',
    sshPassphrase: '',
  });
  const SECRET = new Set(['password', 'sshPrivateKey', 'sshPassword', 'sshPassphrase']);

  const set = (field) => (event) => setForm({ ...form, [field]: event.target.value });
  const errors = fieldErrors(connect.error);

  const submit = () => {
    const credentials = {};

    for (const [field, value] of Object.entries(form)) {
      if (field === 'agentId' || field === 'sshEnabled') continue;
      if (field.startsWith('ssh') && !form.sshEnabled) continue;
      // A blank secret means "leave the stored one alone" — sending an empty
      // string would break a working connection with something the customer
      // cannot retype.
      if (SECRET.has(field) && !String(value).trim()) continue;
      if (String(value).trim()) credentials[field] = field === 'sshPrivateKey' ? String(value) : String(value).trim();
    }
    // Turning the tunnel off clears its host, which is what switches it off.
    if (!form.sshEnabled && stored.sshHost) credentials.sshHost = '';

    connect.mutate(
      { type: 'DATABASE', agentId: form.agentId, credentials },
      { onSuccess: () => setForm({ ...form, password: '' }) },
    );
  };

  const ready = form.host.trim() && form.database.trim() && form.user.trim();

  return (
    <Card role="region" aria-label="Database connection">
      <CardHeader
        title="Your own database"
        description="The agent can answer questions from your live data — reading only, and only from the tables you share."
        action={<ConnectionBadge integration={integration} />}
      />

      <CardBody className="space-y-5">
        <ReadOnlyPromise />

        {integration?.status === 'ERROR' && integration.lastError ? (
          <FormError>{integration.lastError}</FormError>
        ) : null}

        {connected && live.writable ? <WritableWarning /> : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="block font-medium text-ink">Answered by</span>
            <select
              value={form.agentId}
              onChange={set('agentId')}
              className="mt-1.5 block w-full rounded-lg border border-line-strong bg-surface-raised px-3 py-2 text-sm text-ink"
            >
              {agents.map((agent) => (
                <option key={agent.id} value={agent.id}>
                  {agent.name}
                </option>
              ))}
            </select>
          </label>

          <label className="block text-sm">
            <span className="block font-medium text-ink">Engine</span>
            <select
              value={form.engine}
              onChange={(event) =>
                setForm({
                  ...form,
                  engine: event.target.value,
                  // The default port follows the engine, because a customer who
                  // switches and leaves 5432 gets a connection error that says
                  // nothing useful.
                  port: event.target.value === 'mysql' ? '3306' : '5432',
                })
              }
              className="mt-1.5 block w-full rounded-lg border border-line-strong bg-surface-raised px-3 py-2 text-sm text-ink"
            >
              <option value="postgres">PostgreSQL</option>
              <option value="mysql">MySQL</option>
            </select>
          </label>

          <Field label="Host" value={form.host} onChange={set('host')} placeholder="db.example.com" error={errors.host} />
          <Field label="Port" value={form.port} onChange={set('port')} error={errors.port} />
          <Field
            label="Database"
            value={form.database}
            onChange={set('database')}
            placeholder="production"
            error={errors.database}
          />
          <Field
            label="Username"
            value={form.user}
            onChange={set('user')}
            placeholder="agent_readonly"
            hint="A read-only account. See above."
            error={errors.user}
          />
          <Field
            className="sm:col-span-2"
            label="Password"
            type="password"
            autoComplete="off"
            value={form.password}
            onChange={set('password')}
            placeholder={integration ? 'Stored — leave blank to keep it' : ''}
            hint="Encrypted before it is stored, and never shown again."
            error={errors.password}
          />
        </div>

        <SshFields form={form} set={set} setForm={setForm} stored={stored} pinned={integration?.config?.sshHostKey} errors={errors} />

        {errors.form ? <FormError>{errors.form}</FormError> : null}

        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={submit} disabled={connect.isPending || !ready || !mayManage}>
            <Plug className="mr-1.5 h-4 w-4" aria-hidden="true" />
            {connect.isPending ? 'Connecting…' : integration ? 'Save changes' : 'Connect'}
          </Button>

          {integration ? (
            <>
              <Button variant="secondary" onClick={() => check.mutate(integration.id)} disabled={check.isPending}>
                <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden="true" />
                {check.isPending ? 'Checking…' : 'Check connection'}
              </Button>
              <Button variant="ghost" onClick={() => disconnect.mutate(integration.id)} disabled={disconnect.isPending || !mayManage}>
                <Unplug className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Disconnect
              </Button>
            </>
          ) : null}
        </div>

        {connected ? (
          <>
            <TableSharing shared={live.allowedTables ?? []} mayManage={mayManage} />
            {mayManage ? <TryQuestion /> : null}
            <QueryLog />
          </>
        ) : null}
      </CardBody>
    </Card>
  );
}

// =============================================================================

/**
 * What is actually enforced, stated before the form.
 *
 * Not reassurance — a list of mechanisms, so somebody technical can check each
 * one. "Trust us" is what every product says; this says what it does.
 */
function ReadOnlyPromise() {
  return (
    <div className="rounded-lg border border-success/25 bg-success-soft px-3.5 py-3">
      <p className="flex items-center gap-1.5 text-sm font-medium text-ink">
        <ShieldCheck className="h-4 w-4 text-success" aria-hidden="true" />
        Reading only, three ways over
      </p>
      <ul className="mt-1.5 space-y-1 text-sm text-ink-muted">
        <li>Every query is parsed first. Anything but one SELECT over your shared tables is refused.</li>
        <li>Queries run inside a read-only transaction with a ten-second limit, so your database refuses a write itself.</li>
        <li>We check whether the account you gave us can write, and tell you if it can.</li>
      </ul>
      <p className="mt-2 text-xs text-ink-subtle">
        Create a dedicated account with <code>SELECT</code> and nothing else. Every query the agent
        runs — and every one that was refused — is listed below.
      </p>
    </div>
  );
}

/**
 * The warning that matters most on this screen.
 *
 * A customer who pasted their application's main credentials should see this
 * before anybody asks the agent anything — not discover it afterwards.
 */
function WritableWarning() {
  return (
    <div className="rounded-lg border border-warning/40 bg-warning-soft px-3.5 py-3">
      <p className="flex items-center gap-1.5 text-sm font-medium text-ink">
        <AlertTriangle className="h-4 w-4 text-warning" aria-hidden="true" />
        This account can modify your data
      </p>
      <p className="mt-1 text-sm text-ink-muted">
        The other two protections still apply, so nothing here will write to your database. But an
        account that <em>can</em> write is one mistake away from something that does. Create one with
        only <code>SELECT</code> and reconnect with it.
      </p>
    </div>
  );
}

/** Choosing what the agent may read (module 24.03). */
function TableSharing({ shared, mayManage }) {
  const schema = useDatabaseSchema(true);
  const share = useShareTables();
  const [open, setOpen] = useState(null);

  const tables = schema.data ?? [];
  const selected = new Set(shared.map((name) => name.toLowerCase()));

  const toggle = (qualified) => {
    const next = new Set(selected);
    if (next.has(qualified.toLowerCase())) next.delete(qualified.toLowerCase());
    else next.add(qualified.toLowerCase());

    share.mutate(
      tables.filter((t) => next.has(t.qualified.toLowerCase())).map((t) => t.qualified),
    );
  };

  if (schema.isLoading) return <p className="text-sm text-ink-muted">Reading your schema…</p>;
  if (schema.isError) return <FormError>{schema.error.message}</FormError>;

  return (
    <div className="border-t border-line pt-5">
      <p className="text-sm font-medium text-ink">Tables the agent may read</p>
      <p className="mt-0.5 text-sm text-ink-muted">
        Nothing is shared until you share it. A view is often the safer choice — it lets you expose
        the columns you want without the ones you do not.
      </p>

      {tables.length === 0 ? (
        <p className="mt-2 text-sm text-ink-muted">That account cannot see any tables.</p>
      ) : (
        <ul className="mt-3 space-y-1.5">
          {tables.map((table) => (
            <li key={table.qualified} className="rounded-lg border border-line bg-surface px-3 py-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-sm text-ink">
                  <input
                    type="checkbox"
                    checked={selected.has(table.qualified.toLowerCase())}
                    onChange={() => toggle(table.qualified)}
                    disabled={share.isPending || !mayManage}
                    className="rounded border-line-strong"
                  />
                  <code>{table.qualified}</code>
                  {table.kind === 'view' ? <Badge tone="info">view</Badge> : null}
                </label>

                <button
                  type="button"
                  onClick={() => setOpen(open === table.qualified ? null : table.qualified)}
                  className="text-xs text-ink-muted hover:text-ink"
                >
                  {table.columns.length} columns
                </button>
              </div>

              {open === table.qualified ? (
                <p className="mt-1.5 text-xs text-ink-subtle">
                  {table.columns.map((column) => `${column.name} ${column.type}`).join(', ')}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {share.isError ? <div className="mt-2"><FormError>{share.error.message}</FormError></div> : null}
    </div>
  );
}

/** Try a question, and see the SQL it produced. */
function TryQuestion() {
  const [question, setQuestion] = useState('');
  const attempt = useTryQuestion();
  const result = attempt.data?.data;

  return (
    <div className="border-t border-line pt-5">
      <p className="text-sm font-medium text-ink">Try a question</p>
      <p className="mt-0.5 text-sm text-ink-muted">
        Runs the whole thing and shows you the query it wrote — before anybody else asks it
        anything.
      </p>

      <div className="mt-2 flex flex-wrap gap-2">
        <input
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder="How many orders shipped last week?"
          className="min-w-48 flex-1 rounded-lg border border-line-strong bg-surface-raised px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-brand-500/40"
        />
        <Button onClick={() => attempt.mutate(question)} disabled={!question.trim() || attempt.isPending}>
          <Play className="mr-1.5 h-4 w-4" aria-hidden="true" />
          {attempt.isPending ? 'Asking…' : 'Try it'}
        </Button>
      </div>

      {attempt.isError ? <div className="mt-2"><FormError>{attempt.error.message}</FormError></div> : null}

      {result ? (
        result.ran ? (
          <div className="mt-3 space-y-2">
            <pre className="overflow-x-auto rounded-lg border border-line bg-surface-sunken px-3 py-2 text-xs text-ink">
              {result.sql}
            </pre>
            <p className="text-sm text-ink-muted">
              Read {result.tables.join(', ')} — {result.rowCount}{' '}
              {result.rowCount === 1 ? 'row' : 'rows'} in {result.tookMs} ms.
            </p>
          </div>
        ) : (
          <p className="mt-3 text-sm text-ink-muted">
            <AlertTriangle className="mr-1 inline h-4 w-4" aria-hidden="true" />
            Nothing was run. The log below says why.
          </p>
        )
      ) : null}
    </div>
  );
}

/** The audit trail (module 24.06). */
function QueryLog() {
  const log = useQueryLog(true);
  const entries = log.data ?? [];

  return (
    <div className="border-t border-line pt-5">
      <p className="text-sm font-medium text-ink">What the agent has read</p>
      <p className="mt-0.5 text-sm text-ink-muted">
        Every query, including the ones that were refused.
      </p>

      {entries.length === 0 ? (
        <p className="mt-2 text-sm text-ink-muted">Nothing yet.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {entries.slice(0, 20).map((entry) => (
            <li key={entry.id} className="rounded-lg border border-line bg-surface px-3 py-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-sm text-ink">{entry.question}</p>
                <OutcomeBadge entry={entry} />
              </div>

              {entry.sql ? (
                <pre className="mt-1.5 overflow-x-auto text-xs text-ink-subtle">{entry.sql}</pre>
              ) : null}

              <p className="mt-1 text-xs text-ink-subtle">
                {entry.outcome === 'ran'
                  ? `${entry.rowCount} ${entry.rowCount === 1 ? 'row' : 'rows'} from ${entry.tables.join(', ')} in ${entry.durationMs} ms`
                  : (entry.error ?? blockedLabel(entry.blockedReason))}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function OutcomeBadge({ entry }) {
  if (entry.outcome === 'ran') return <Badge tone="success">Ran</Badge>;
  if (entry.outcome === 'failed') return <Badge tone="warning">Failed</Badge>;
  return <Badge tone="danger">Refused</Badge>;
}

function blockedLabel(reason) {
  switch (reason) {
    case 'not_a_select':
      return 'It was not a SELECT.';
    case 'multiple_statements':
      return 'It contained more than one statement.';
    case 'comment':
      return 'It contained a comment.';
    case 'table_not_allowed':
      return 'It read a table you have not shared.';
    case 'system_schema':
      return 'It read the system catalogue.';
    case 'forbidden_function':
      return 'It used a function that reaches outside the query.';
    case 'select_into':
      return 'It would have created a table.';
    case 'not_a_data_question':
      return 'Not a question your data can answer.';
    default:
      return 'Refused by the query guard.';
  }
}

function ConnectionBadge({ integration }) {
  if (!integration) return <Badge tone="neutral">Not connected</Badge>;

  const tones = {
    CONNECTED: 'success',
    ERROR: 'danger',
    PENDING_VERIFICATION: 'warning',
    DISCONNECTED: 'neutral',
  };

  const labels = {
    CONNECTED: 'Connected',
    ERROR: 'Needs attention',
    PENDING_VERIFICATION: 'Checking',
    DISCONNECTED: 'Disconnected',
  };

  return <Badge tone={tones[integration.status] ?? 'neutral'}>{labels[integration.status]}</Badge>;
}

function fieldErrors(error) {
  if (!error) return {};

  const details = Array.isArray(error.details) ? error.details : [];
  const byField = {};

  for (const problem of details) {
    const field = problem.field ?? problem.path?.[0] ?? 'form';
    byField[field] ??= problem.message;
  }

  byField.form ??= details.length > 0 ? undefined : error.message;
  return byField;
}

/**
 * Connecting through SSH (2026-12-11): for a database only reachable from the
 * customer's own server. The database host above is then as that server sees
 * it — often `localhost`. The server's host key is pinned on the first check.
 */
function SshFields({ form, set, setForm, stored, pinned, errors }) {
  return (
    <fieldset className="space-y-3 rounded-lg border border-line p-4">
      <legend className="px-1 text-sm font-medium text-ink">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={form.sshEnabled}
            onChange={(event) => setForm({ ...form, sshEnabled: event.target.checked })}
          />
          Connect through an SSH tunnel
        </label>
      </legend>
      {form.sshEnabled ? (
        <>
          <p className="text-sm text-ink-muted">
            We connect to your SSH server and reach the database from there, so the database never has to be on the
            internet. Use a dedicated SSH user that can only forward the database port. With a tunnel, the database host
            above is as your server sees it — often <code>localhost</code>.
          </p>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="SSH host" value={form.sshHost} onChange={set('sshHost')} placeholder="bastion.example.com" error={errors.sshHost} />
            <Field label="SSH port" value={form.sshPort} onChange={set('sshPort')} />
            <Field label="SSH user" value={form.sshUser} onChange={set('sshUser')} placeholder="tunnel" />
          </div>
          <div>
            <label htmlFor="ssh-key" className="block text-sm font-medium text-ink">
              Private key
            </label>
            <textarea
              id="ssh-key"
              rows={4}
              spellCheck={false}
              autoComplete="off"
              value={form.sshPrivateKey}
              onChange={set('sshPrivateKey')}
              placeholder={stored.sshPrivateKey ? 'Stored — leave blank to keep it' : 'Paste the whole private key file (OpenSSH or PEM)'}
              className="mt-1.5 block w-full rounded-lg border border-line-strong bg-surface-raised px-3 py-2 font-mono text-xs text-ink focus:outline-none focus:ring-2 focus:ring-brand-500/40"
            />
            <p className="mt-1.5 text-sm text-ink-muted">Encrypted before it is stored, and never shown again.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Key passphrase (if any)"
              type="password"
              autoComplete="off"
              value={form.sshPassphrase}
              onChange={set('sshPassphrase')}
            />
            <Field
              label="Or SSH password"
              type="password"
              autoComplete="off"
              value={form.sshPassword}
              onChange={set('sshPassword')}
              hint="A key is safer than a password."
            />
          </div>
          {pinned ? (
            <p className="text-sm text-ink-muted">
              Trusted server key: <code className="break-all text-xs">{pinned}</code>. If it ever changes, the connection
              is refused until you reconnect.
            </p>
          ) : (
            <p className="text-sm text-ink-muted">The server&apos;s key is remembered on the first successful check.</p>
          )}
        </>
      ) : null}
    </fieldset>
  );
}
