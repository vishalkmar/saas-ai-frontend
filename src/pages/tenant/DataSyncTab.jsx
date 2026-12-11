import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy, Database, Globe, KeyRound, Pause, Play, RefreshCw, Send, Trash2 } from 'lucide-react';

import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '@/components/ui/Card.jsx';
import { DataTable } from '@/components/ui/DataTable.jsx';
import { Field, FormError } from '@/components/ui/Field.jsx';
import { Select } from '@/components/ui/Select.jsx';
import { useConfirm, useToast } from '@/components/ui/feedback.jsx';
import { ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import { useAgentChoice } from '@/lib/api/answers.js';
import {
  useCreateSync,
  useDataSync,
  useDeleteSync,
  useIssueSyncKey,
  usePreviewSync,
  useRunSync,
  useSyncRecords,
  useUpdateSync,
} from '@/lib/api/data-sync.js';
import { formatDateTime } from '@/lib/format.js';
import { useCan } from '@/lib/permissions.js';
import { safeHref } from '@/lib/safe-url.js';

/**
 * Data Sync (2026-12-11, owner request): keep this agent trained on your own
 * platform as it changes, without uploading files or registering one Live API
 * per route. Three ways in — your server pushes, we fetch one URL on a
 * schedule, or we run a read-only query on your database — and one list of
 * what the agent has learned from them.
 */

const INTERVALS = [
  { value: '', label: 'Only when I run it' },
  { value: 'hourly', label: 'Every hour' },
  { value: 'every6h', label: 'Every 6 hours' },
  { value: 'daily', label: 'Every day' },
];
const KIND_LABEL = { PUSH: 'Push API', URL: 'URL feed', DATABASE: 'Database' };
const INTERVAL_LABEL = { hourly: 'Hourly', every6h: 'Every 6 h', daily: 'Daily' };

const fieldErrors = (error) =>
  Object.fromEntries((Array.isArray(error?.details) ? error.details : []).map((d) => [d.path ?? d.field, d.message]));

export function DataSyncTab() {
  const { agentId, agents, isPending } = useAgentChoice();
  const sync = useDataSync(agentId);

  if (isPending || (agentId && sync.isPending)) return <SkeletonRows rows={6} />;
  if (!agentId || agents.length === 0) {
    return <p className="text-sm text-ink-muted">Create an AI on My AI Agents first, then connect its data here.</p>;
  }
  if (sync.error) return <ErrorState error={sync.error} onRetry={sync.refetch} />;

  const scheduled = sync.data.syncs.filter((entry) => entry.kind !== 'PUSH');
  const pushed = sync.data.syncs.find((entry) => entry.kind === 'PUSH');

  return (
    <div className="space-y-6">
      <p className="text-sm text-ink-muted">
        Keep this AI in step with your own website, app or database. Whatever changes there — a new product, a new
        price, a deleted article — the AI learns within minutes. Use one way or all three.
      </p>
      <PushCard agentId={agentId} push={sync.data.push} recordCount={pushed?.recordCount ?? 0} />
      <UrlSyncCard agentId={agentId} />
      <DatabaseSyncCard agentId={agentId} />
      <SyncsCard agentId={agentId} syncs={scheduled} />
      <RecordsCard agentId={agentId} />
    </div>
  );
}

// =============================================================================

function CopyBox({ value, label }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center gap-2">
      <code className="flex-1 overflow-x-auto whitespace-nowrap rounded-lg bg-surface-sunken p-2 text-xs text-ink">{value}</code>
      <Button
        variant="secondary"
        size="sm"
        aria-label={`Copy ${label}`}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          } catch {
            // Refused clipboard access: the value is on screen to select.
          }
        }}
      >
        {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
      </Button>
    </div>
  );
}

function PushCard({ agentId, push, recordCount }) {
  const can = useCan();
  const confirm = useConfirm();
  const toast = useToast();
  const issue = useIssueSyncKey(agentId);
  const [secret, setSecret] = useState(null);
  const shown = secret ?? 'YOUR_SYNC_KEY';

  const makeKey = async () => {
    if (push.key) {
      const ok = await confirm({
        title: 'Replace the sync key?',
        description: `The current key (${push.key.keyPrefix}…) stops working immediately. Update your server with the new one.`,
        confirmLabel: 'Make a new key',
        destructive: true,
      });
      if (!ok) return;
    }
    issue.mutate(undefined, {
      onSuccess: (data) => setSecret(data.key),
      onError: (error) => toast.error('Could not create the key', { description: error.message }),
    });
  };

  const curl = `curl -X PUT ${push.endpoint} \\
  -H "Authorization: Bearer ${shown}" \\
  -H "Content-Type: application/json" \\
  -d '{"records":[{"id":"sku-123","title":"Blue mug","content":"A 350 ml ceramic mug.","url":"https://yourshop.com/p/sku-123","fields":{"price":499,"stock":12}}]}'`;

  const node = `// Call this whenever something changes — after a save, from a queue, or on a cron.
await fetch('${push.endpoint}', {
  method: 'PUT',
  headers: { Authorization: 'Bearer ' + process.env.AGENT_SYNC_KEY, 'Content-Type': 'application/json' },
  body: JSON.stringify({ records: products.map((p) => ({
    id: String(p.id), title: p.name, content: p.description, url: p.url,
    fields: { price: p.price, stock: p.stock, category: p.category },
  })) }),
});

// Deleted something? Tell the AI to forget it:
await fetch('${push.endpoint}', {
  method: 'DELETE',
  headers: { Authorization: 'Bearer ' + process.env.AGENT_SYNC_KEY, 'Content-Type': 'application/json' },
  body: JSON.stringify({ ids: ['sku-123'] }),
});`;

  return (
    <Card>
      <CardHeader
        title={
          <span className="flex items-center gap-2">
            <Send className="size-4" aria-hidden /> Push from your platform
          </span>
        }
        description="Your server sends records whenever they change. Best for anything that changes often — one call, no matter how many routes your app has."
        action={<Badge tone={recordCount > 0 ? 'success' : 'neutral'}>{recordCount} records</Badge>}
      />
      <CardBody className="space-y-4 text-sm">
        <div className="space-y-1">
          <p className="font-medium text-ink">Endpoint</p>
          <CopyBox value={push.endpoint} label="endpoint" />
          <p className="text-xs text-ink-muted">
            Up to {push.limits.recordsPerCall} records per call, {push.limits.recordsPerAgent.toLocaleString()} per AI.
            Send the same id again to update it; unchanged records cost nothing.
          </p>
        </div>

        <div className="space-y-2">
          <p className="flex items-center gap-2 font-medium text-ink">
            <KeyRound className="size-4" aria-hidden /> Sync key
            {push.key ? <code className="text-xs text-ink-muted">{push.key.keyPrefix}…</code> : null}
          </p>
          <p className="text-xs text-ink-muted">
            It can only add and remove this AI&apos;s knowledge — it cannot chat or read conversations. Keep it on your
            server, never in a browser or app.
          </p>
          {secret ? (
            <div className="space-y-1 rounded-lg border border-warning/40 bg-warning-soft p-3">
              <p className="text-xs font-medium text-ink">Copy it now — it is shown only once.</p>
              <CopyBox value={secret} label="sync key" />
            </div>
          ) : null}
          {can('agents:manage_keys') ? (
            <Button size="sm" variant={push.key ? 'secondary' : 'primary'} onClick={makeKey} disabled={issue.isPending}>
              {push.key ? <RefreshCw className="size-4" aria-hidden /> : <KeyRound className="size-4" aria-hidden />}
              {push.key ? 'Replace sync key' : 'Create sync key'}
            </Button>
          ) : null}
        </div>

        <details className="rounded-lg border border-line p-3">
          <summary className="cursor-pointer font-medium text-ink">Code to send records</summary>
          <p className="mt-3 text-xs font-medium uppercase tracking-wide text-ink-subtle">curl</p>
          <pre className="mt-1 overflow-x-auto rounded-lg bg-surface-sunken p-3 text-xs text-ink">{curl}</pre>
          <p className="mt-3 text-xs font-medium uppercase tracking-wide text-ink-subtle">Node.js</p>
          <pre className="mt-1 overflow-x-auto rounded-lg bg-surface-sunken p-3 text-xs text-ink">{node}</pre>
        </details>
      </CardBody>
    </Card>
  );
}

// =============================================================================

function Preview({ result }) {
  if (!result) return null;
  return (
    <div className="space-y-2 rounded-lg border border-line p-3 text-sm">
      <p className="font-medium text-ink">
        Found {result.found} record{result.found === 1 ? '' : 's'} in the first page. The first ones, as the AI will
        learn them:
      </p>
      <pre className="max-h-64 overflow-auto rounded-lg bg-surface-sunken p-3 text-xs text-ink">
        {JSON.stringify(result.sample, null, 2)}
      </pre>
    </div>
  );
}

function ScheduleFields({ form, set }) {
  const id = useId();
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Select label="How often" value={form.interval} onChange={set('interval')} options={INTERVALS} />
      <label htmlFor={id} className="flex items-start gap-2 self-end pb-2 text-sm text-ink">
        <input id={id} type="checkbox" checked={form.deleteMissing} onChange={set('deleteMissing')} className="mt-0.5" />
        Forget records that disappear from the source
      </label>
    </div>
  );
}

function useSyncForm(initial) {
  const [form, setForm] = useState(initial);
  const set = (key) => (event) =>
    setForm((current) => ({
      ...current,
      [key]: event.target.type === 'checkbox' ? event.target.checked : event.target.value,
    }));
  return [form, set, setForm];
}

const clean = (body) => Object.fromEntries(Object.entries(body).filter(([, value]) => value !== '' && value !== undefined));

function UrlSyncCard({ agentId }) {
  const can = useCan();
  const toast = useToast();
  const create = useCreateSync(agentId);
  const preview = usePreviewSync(agentId);
  const [form, set, setForm] = useSyncForm({
    name: '',
    url: '',
    recordsPath: '',
    idField: 'id',
    titleField: '',
    contentField: '',
    urlField: '',
    nextField: '',
    headerName: '',
    headerValue: '',
    interval: 'hourly',
    deleteMissing: true,
  });
  const mapping = clean({
    url: form.url.trim(),
    recordsPath: form.recordsPath.trim(),
    idField: form.idField.trim(),
    titleField: form.titleField.trim(),
    contentField: form.contentField.trim(),
    urlField: form.urlField.trim(),
    nextField: form.nextField.trim(),
    headerName: form.headerName.trim(),
    headerValue: form.headerValue,
  });
  const errors = fieldErrors(create.error ?? preview.error);
  const mayAdd = can('knowledge:add');

  return (
    <Card>
      <CardHeader
        title={
          <span className="flex items-center gap-2">
            <Globe className="size-4" aria-hidden /> Sync from one URL
          </span>
        }
        description="Point at one JSON endpoint of yours — a list of products, posts or listings (it can be an endpoint you already have). We read it on a schedule and keep the AI up to date."
      />
      <CardBody className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Name" value={form.name} onChange={set('name')} placeholder="Products" error={errors.name} />
          <Field
            label="Address"
            type="url"
            value={form.url}
            onChange={set('url')}
            placeholder="https://api.yourshop.com/products"
            error={errors.url}
          />
          <Field
            label="Records path (where the list is)"
            value={form.recordsPath}
            onChange={set('recordsPath')}
            placeholder="data.items — leave empty if the response is the list"
            error={errors.recordsPath}
          />
          <Field label="Id field" value={form.idField} onChange={set('idField')} placeholder="id" error={errors.idField} />
          <Field label="Title field" value={form.titleField} onChange={set('titleField')} placeholder="name (optional)" />
          <Field label="Text field" value={form.contentField} onChange={set('contentField')} placeholder="description (optional)" />
          <Field label="Link field" value={form.urlField} onChange={set('urlField')} placeholder="url (optional)" />
          <Field
            label="Next page field"
            value={form.nextField}
            onChange={set('nextField')}
            placeholder="links.next (optional, for paged APIs)"
          />
          <Field
            label="Auth header name"
            value={form.headerName}
            onChange={set('headerName')}
            placeholder="Authorization (optional)"
            error={errors.headerName}
          />
          <Field
            label="Auth header value"
            type="password"
            value={form.headerValue}
            onChange={set('headerValue')}
            placeholder="Bearer … — stored encrypted"
            autoComplete="off"
          />
        </div>
        <p className="text-xs text-ink-muted">
          Every other field of each item is learned too (price, stock, category…). Only public addresses are fetched.
        </p>
        <ScheduleFields form={form} set={set} />
        <FormError>{(create.error ?? preview.error) && !Object.keys(errors).length ? (create.error ?? preview.error).message : null}</FormError>
        <Preview result={preview.data} />
        {mayAdd ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" disabled={!form.url.trim() || preview.isPending} onClick={() => preview.mutate({ kind: 'URL', ...mapping })}>
              {preview.isPending ? 'Reading…' : 'Test it'}
            </Button>
            <Button
              disabled={!form.url.trim() || form.name.trim().length < 2 || create.isPending}
              onClick={() =>
                create.mutate(
                  { kind: 'URL', name: form.name.trim(), ...mapping, interval: form.interval || null, deleteMissing: form.deleteMissing },
                  {
                    onSuccess: () => {
                      toast.success('URL sync added', { description: 'It runs now, then on its schedule.' });
                      setForm((current) => ({ ...current, name: '', url: '', headerValue: '' }));
                      preview.reset();
                    },
                  },
                )
              }
            >
              Add URL sync
            </Button>
          </div>
        ) : null}
      </CardBody>
    </Card>
  );
}

function DatabaseSyncCard({ agentId }) {
  const can = useCan();
  const toast = useToast();
  const create = useCreateSync(agentId);
  const preview = usePreviewSync(agentId);
  const [form, set, setForm] = useSyncForm({
    name: '',
    sql: '',
    idColumn: 'id',
    titleColumn: '',
    contentColumn: '',
    urlColumn: '',
    interval: 'daily',
    deleteMissing: true,
  });
  const body = clean({
    sql: form.sql.trim(),
    idColumn: form.idColumn.trim(),
    titleColumn: form.titleColumn.trim(),
    contentColumn: form.contentColumn.trim(),
    urlColumn: form.urlColumn.trim(),
  });
  const errors = fieldErrors(create.error ?? preview.error);
  const failure = create.error ?? preview.error;

  return (
    <Card>
      <CardHeader
        title={
          <span className="flex items-center gap-2">
            <Database className="size-4" aria-hidden /> Sync from your database
          </span>
        }
        description="A read-only SELECT on your connected database, run on a schedule; each row becomes something the AI knows."
      />
      <CardBody className="space-y-4 text-sm">
        <p className="text-ink-muted">
          Uses the database connected on{' '}
          <Link to="/app/integrations" className="text-link underline">
            Integrations
          </Link>{' '}
          — directly, or through an SSH tunnel to a server of yours if the database is not on the internet. Only the
          tables you shared there can be read, and nothing can ever be written.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Name" value={form.name} onChange={set('name')} placeholder="Products table" error={errors.name} />
          <Field label="Id column" value={form.idColumn} onChange={set('idColumn')} placeholder="id" />
        </div>
        <div>
          <label htmlFor="sync-sql" className="block text-sm font-medium text-ink">
            SELECT query
          </label>
          <textarea
            id="sync-sql"
            value={form.sql}
            onChange={set('sql')}
            rows={4}
            spellCheck={false}
            placeholder="SELECT id, name, description, price, stock FROM products WHERE active = true"
            className="mt-1.5 block w-full rounded-lg border border-line-strong bg-surface-raised px-3 py-2 font-mono text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-500/40"
          />
          {errors.sql ? (
            <p role="alert" className="mt-1.5 text-sm text-danger">
              {errors.sql}
            </p>
          ) : null}
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Title column" value={form.titleColumn} onChange={set('titleColumn')} placeholder="name" />
          <Field label="Text column" value={form.contentColumn} onChange={set('contentColumn')} placeholder="description" />
          <Field label="Link column" value={form.urlColumn} onChange={set('urlColumn')} placeholder="url" />
        </div>
        <ScheduleFields form={form} set={set} />
        <FormError>{failure && !errors.sql && !errors.name ? failure.message : null}</FormError>
        <Preview result={preview.data} />
        {can('knowledge:add') ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" disabled={form.sql.trim().length < 10 || preview.isPending} onClick={() => preview.mutate({ kind: 'DATABASE', ...body })}>
              {preview.isPending ? 'Running…' : 'Test it'}
            </Button>
            <Button
              disabled={form.sql.trim().length < 10 || form.name.trim().length < 2 || create.isPending}
              onClick={() =>
                create.mutate(
                  { kind: 'DATABASE', name: form.name.trim(), ...body, interval: form.interval || null, deleteMissing: form.deleteMissing },
                  {
                    onSuccess: () => {
                      toast.success('Database sync added', { description: 'It runs now, then on its schedule.' });
                      setForm((current) => ({ ...current, name: '', sql: '' }));
                      preview.reset();
                    },
                  },
                )
              }
            >
              Add database sync
            </Button>
          </div>
        ) : null}
      </CardBody>
    </Card>
  );
}

// =============================================================================

function SyncsCard({ agentId, syncs }) {
  const can = useCan();
  const toast = useToast();
  const confirm = useConfirm();
  const run = useRunSync(agentId);
  const update = useUpdateSync(agentId);
  const remove = useDeleteSync(agentId);

  const runNow = (sync) =>
    run.mutate(sync.id, {
      onSuccess: (result) =>
        result.ok
          ? toast.success(`${sync.name} synced`, {
              description: `${result.fetched} read · ${result.created} new · ${result.updated} changed · ${result.removed} removed`,
            })
          : toast.error(`${sync.name} failed`, { description: result.error }),
      onError: (error) => toast.error('Could not run it', { description: error.message }),
    });

  const columns = [
    {
      key: 'name',
      header: 'Sync',
      sortValue: (sync) => sync.name,
      render: (sync) => (
        <div>
          <p className="font-medium text-ink">{sync.name}</p>
          <p className="text-xs text-ink-muted">
            {KIND_LABEL[sync.kind]} · {sync.interval ? INTERVAL_LABEL[sync.interval] : 'By hand'}
            {sync.status === 'PAUSED' ? ' · paused' : ''}
          </p>
        </div>
      ),
    },
    { key: 'records', header: 'Records', align: 'right', render: (sync) => <span className="tabular-nums">{sync.recordCount}</span> },
    {
      key: 'last',
      header: 'Last run',
      render: (sync) =>
        sync.lastRunAt ? (
          <div className="text-xs">
            <Badge tone={sync.lastResult?.ok ? 'success' : 'danger'}>{sync.lastResult?.ok ? 'OK' : 'Failed'}</Badge>{' '}
            <span className="text-ink-muted">{formatDateTime(sync.lastRunAt)}</span>
            {sync.lastResult?.ok ? (
              <p className="text-ink-muted">
                {sync.lastResult.fetched} read · {sync.lastResult.created} new · {sync.lastResult.updated} changed ·{' '}
                {sync.lastResult.removed} removed
              </p>
            ) : (
              <p className="text-danger">{sync.lastResult?.error}</p>
            )}
          </div>
        ) : (
          <span className="text-xs text-ink-subtle">Not run yet</span>
        ),
    },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      render: (sync) =>
        can('knowledge:add') ? (
          <div className="flex justify-end gap-1">
            <Button size="sm" variant="secondary" onClick={() => runNow(sync)} disabled={run.isPending}>
              <RefreshCw className="size-4" aria-hidden /> Run now
            </Button>
            <Button
              size="sm"
              variant="ghost"
              aria-label={sync.status === 'PAUSED' ? `Resume ${sync.name}` : `Pause ${sync.name}`}
              onClick={() => update.mutate({ id: sync.id, status: sync.status === 'PAUSED' ? 'ACTIVE' : 'PAUSED' })}
            >
              {sync.status === 'PAUSED' ? <Play className="size-4" aria-hidden /> : <Pause className="size-4" aria-hidden />}
            </Button>
            {can('knowledge:delete') ? (
              <Button
                size="sm"
                variant="ghost"
                className="text-danger"
                aria-label={`Delete ${sync.name}`}
                onClick={async () => {
                  const ok = await confirm({
                    title: `Delete ${sync.name}?`,
                    description: `The AI forgets the ${sync.recordCount} records it brought in.`,
                    confirmLabel: 'Delete sync',
                    destructive: true,
                  });
                  if (ok) remove.mutate(sync.id);
                }}
              >
                <Trash2 className="size-4" aria-hidden />
              </Button>
            ) : null}
          </div>
        ) : null,
    },
  ];

  return (
    <Card>
      <CardHeader title="Scheduled syncs" description="URL feeds and database queries for this AI." />
      <DataTable
        columns={columns}
        rows={syncs}
        rowKey={(sync) => sync.id}
        caption="Scheduled syncs"
        empty={{ title: 'No scheduled syncs yet', description: 'Add a URL or database sync above.' }}
      />
    </Card>
  );
}

function RecordsCard({ agentId }) {
  const [query, setQuery] = useState('');
  const records = useSyncRecords(agentId, query.trim());
  const columns = [
    { key: 'externalId', header: 'Your id', render: (row) => <code className="text-xs">{row.externalId}</code> },
    {
      key: 'name',
      header: 'Title',
      render: (row) =>
        safeHref(row.url, { allow: ['https:', 'http:'] }) ? (
          <a
            href={safeHref(row.url, { allow: ['https:', 'http:'] })}
            target="_blank"
            rel="noreferrer noopener"
            className="text-link hover:underline"
          >
            {row.name}
          </a>
        ) : (
          row.name
        ),
    },
    {
      key: 'status',
      header: 'Learned',
      render: (row) => (
        <Badge tone={row.status === 'INDEXED' ? 'success' : row.status === 'FAILED' ? 'danger' : 'neutral'}>
          {row.status === 'INDEXED' ? 'Ready' : row.status.toLowerCase()}
        </Badge>
      ),
    },
    { key: 'updatedAt', header: 'Updated', render: (row) => <span className="text-xs text-ink-muted">{formatDateTime(row.updatedAt)}</span> },
  ];
  return (
    <Card>
      <CardHeader
        title="What the AI has learned from your platform"
        description="The newest 50 records from every sync. Search by title or your id."
        action={
          <Field
            label="Search records"
            className="w-56 [&>label]:sr-only"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search…"
          />
        }
      />
      <DataTable
        columns={columns}
        rows={records.data}
        loading={records.isPending}
        error={records.error}
        onRetry={records.refetch}
        rowKey={(row) => row.id}
        caption="Synced records"
        empty={{ title: 'Nothing synced yet', description: 'Records appear here as your syncs bring them in.' }}
      />
    </Card>
  );
}
