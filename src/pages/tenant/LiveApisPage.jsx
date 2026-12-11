import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CircleCheck, CircleX, Eye, KeyRound, Lock, Pencil, Play, Plus, PlugZap, Trash2 } from 'lucide-react';

import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody } from '@/components/ui/Card.jsx';
import { Dialog } from '@/components/ui/Dialog.jsx';
import { Field, FormError } from '@/components/ui/Field.jsx';
import { useConfirm, useToast } from '@/components/ui/feedback.jsx';
import { PageHeader } from '@/components/ui/PageHeader.jsx';
import { Select } from '@/components/ui/Select.jsx';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import { useAgentChoice } from '@/lib/api/answers.js';
import {
  placeholdersOf,
  useCreateLiveApi,
  useDeleteLiveApi,
  useLiveApis,
  useTestLiveApi,
  useUpdateLiveApi,
} from '@/lib/api/live-apis.js';
import { useCan } from '@/lib/permissions.js';

/**
 * Live API Integration (2026-11-18).
 *
 * Read-only (GET) APIs the agent may call while answering — an order's
 * status, stock, a booking's free slots. The agent picks one by its
 * description and fills its parameters; it never sees the URL or the key, and
 * an API is only called while it is switched on.
 */
export function LiveApisPage({ embedded = false }) {
  const mayManage = useCan()('live_apis:manage');
  const { agents, agentId, setAgentId, isPending, error, refetch } = useAgentChoice();
  const list = useLiveApis(agentId);
  const [editing, setEditing] = useState(null); // null | 'new' | api
  const [testing, setTesting] = useState(null);

  if (isPending) return <SkeletonRows rows={6} className="p-6" />;
  if (error) return <ErrorState error={error} onRetry={refetch} />;

  const items = list.data?.items ?? [];

  return (
    <div className={embedded ? 'space-y-6' : 'mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6'}>
      <PageHeader
        level={embedded ? 2 : 1}
        title="Live API Integration"
        description="Let your agent read live data from your own systems — order status, stock, bookings — while it answers. Read-only, and only the APIs you add here."
        meta={
          agents.length > 1 && !embedded ? (
            <Select
              label="Agent"
              hideLabel
              value={agentId}
              onChange={(event) => setAgentId(event.target.value)}
              options={agents.map((agent) => ({ value: agent.id, label: agent.name }))}
            />
          ) : null
        }
        actions={
          agentId && mayManage ? (
            <Button onClick={() => setEditing('new')}>
              <Plus className="size-4" aria-hidden="true" /> Add API
            </Button>
          ) : null
        }
      />

      <ul className="grid gap-3 sm:grid-cols-4" aria-label="How live APIs are kept safe">
        {[
          [Eye, 'GET only', 'The agent can read, never change anything.'],
          [PlugZap, 'Off until you switch it on', 'Test it first; turn it off any time.'],
          [Lock, 'Keys encrypted', 'Header values are stored encrypted and never shown again.'],
          [KeyRound, 'No URLs from the AI', 'It picks an API by name; the address is always yours.'],
        ].map(([Icon, title, text]) => (
          <li key={title} className="rounded-xl border border-line bg-surface-raised p-3">
            <Icon className="size-4 text-link" aria-hidden="true" />
            <p className="mt-1 text-sm font-medium text-ink">{title}</p>
            <p className="text-xs text-ink-muted">{text}</p>
          </li>
        ))}
      </ul>

      {items.length > 0 && !items.some((item) => item.enabled) ? (
        <div
          role="status"
          className="rounded-xl border border-warning/40 bg-warning-soft p-4 text-sm text-ink"
        >
          <p className="font-semibold">No APIs are enabled for this agent</p>
          <p className="mt-1">
            A successful connection test does not switch an API on. Enable the API before asking this agent in
            Playground or through your integration.
          </p>
        </div>
      ) : null}
      {agentId ? (
        <p className="text-sm text-ink-muted">
          Test the connection, review what the agent reads, switch it on, then{' '}
          <Link className="text-link underline" to={`/app/playground?agent=${encodeURIComponent(agentId)}`}>
            ask this agent in Playground
          </Link>
          .
        </p>
      ) : null}

      {list.isPending && agentId ? <SkeletonRows rows={3} /> : null}
      {list.error ? <ErrorState error={list.error} onRetry={list.refetch} /> : null}
      {list.data && items.length === 0 ? (
        <Card>
          <CardBody>
            <EmptyState
              icon={PlugZap}
              title="No live APIs yet"
              description="Add a GET endpoint — like https://api.yourshop.com/orders/{{order_id}} — and describe when the agent should use it."
              action={
                mayManage ? (
                  <Button onClick={() => setEditing('new')}>
                    <Plus className="size-4" aria-hidden="true" /> Add your first API
                  </Button>
                ) : null
              }
            />
          </CardBody>
        </Card>
      ) : null}

      <ul className="space-y-3">
        {items.map((item) => (
          <LiveApiRow
            key={item.id}
            agentId={agentId}
            item={item}
            onEdit={() => setEditing(item)}
            onTest={() => setTesting(item)}
          />
        ))}
      </ul>

      {editing ? (
        <LiveApiDialog
          agentId={agentId}
          item={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
        />
      ) : null}
      {testing ? <TestDialog agentId={agentId} item={testing} onClose={() => setTesting(null)} /> : null}
    </div>
  );
}

function LiveApiRow({ agentId, item, onEdit, onTest }) {
  const mayManage = useCan()('live_apis:manage');
  const update = useUpdateLiveApi(agentId);
  const remove = useDeleteLiveApi(agentId);
  const confirm = useConfirm();
  const toast = useToast();
  const tested = item.lastStatus != null;
  const healthy = tested && item.lastStatus >= 200 && item.lastStatus < 300;

  const toggle = async (enabled) => {
    if (
      enabled &&
      !healthy &&
      !(await confirm({
        title: tested ? 'The last test did not succeed' : 'This API has not been tested',
        description: 'The agent will call it for real customers. Run a test first to see what it reads.',
        confirmLabel: 'Switch on anyway',
      }))
    ) {
      return;
    }
    update.mutate(
      { id: item.id, enabled },
      {
        onSuccess: () =>
          toast.success(enabled ? `${item.name} is on — the agent can use it` : `${item.name} is off`),
        onError: (e) => toast.error('Could not change it', { description: e.message }),
      },
    );
  };

  return (
    <li className="rounded-xl border border-line bg-surface-raised p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-medium text-ink">{item.name}</h3>
            <Badge tone="info">GET</Badge>
            {tested ? (
              <Badge tone={healthy ? 'success' : 'danger'}>Last HTTP status {item.lastStatus}</Badge>
            ) : (
              <Badge>Not tested</Badge>
            )}
          </div>
          <p className="text-sm text-ink-muted">{item.description}</p>
          {!item.enabled ? (
            <p className="text-sm font-medium text-ink-muted">
              Disabled — Playground and customer conversations cannot use this API.
            </p>
          ) : null}
          <p className="truncate font-mono text-xs text-ink-subtle" title={item.url}>
            {item.url}
          </p>
          {item.params.length ? (
            <p className="flex flex-wrap gap-1 text-xs">
              {item.params.map((param) => (
                <span
                  key={param.name}
                  className="rounded-full bg-surface-sunken px-2 py-0.5 font-mono text-ink-muted"
                >
                  {param.name}
                  {param.required ? '*' : ''}
                </span>
              ))}
            </p>
          ) : null}
          <p className="text-xs text-ink-subtle">
            {item.calls
              ? `Called ${item.calls} time${item.calls === 1 ? '' : 's'} by the agent`
              : 'Not called yet'}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          <label className="flex items-center gap-2 text-sm font-medium text-ink">
            {item.enabled ? 'On' : 'Off'}
            <input
              type="checkbox"
              role="switch"
              aria-label={`Let the agent use ${item.name}`}
              checked={item.enabled}
              disabled={update.isPending || !mayManage}
              onChange={(event) => toggle(event.target.checked)}
              className="size-5 accent-brand-600"
            />
          </label>
          {mayManage ? (
            <div className="flex gap-1">
              <Button size="sm" variant="secondary" onClick={onTest}>
                <Play className="size-4" aria-hidden="true" /> Test
              </Button>
              <Button size="sm" variant="ghost" aria-label={`Edit ${item.name}`} onClick={onEdit}>
                <Pencil className="size-4" aria-hidden="true" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Delete ${item.name}`}
                onClick={async () => {
                  if (
                    await confirm({
                      title: `Delete ${item.name}?`,
                      description: 'The agent stops using it straight away, and its stored key is removed.',
                      confirmLabel: 'Delete',
                      destructive: true,
                    })
                  ) {
                    remove.mutate(item.id, {
                      onError: (e) => toast.error('Could not delete', { description: e.message }),
                    });
                  }
                }}
              >
                <Trash2 className="size-4 text-danger" aria-hidden="true" />
              </Button>
            </div>
          ) : null}
        </div>
      </div>
    </li>
  );
}

const emptyParam = () => ({ name: '', description: '', required: true, example: '' });

function LiveApiDialog({ agentId, item, onClose }) {
  const create = useCreateLiveApi(agentId);
  const update = useUpdateLiveApi(agentId);
  const toast = useToast();
  const [form, setForm] = useState(() => ({
    name: item?.name ?? '',
    description: item?.description ?? '',
    url: item?.url ?? '',
    params: item?.params?.length ? item.params : [],
    headers: item?.headers?.map(({ key, value }) => ({ key, value })) ?? [],
    responsePath: item?.responsePath ?? '',
  }));
  const set = (patch) => setForm((current) => ({ ...current, ...patch }));
  const busy = create.isPending || update.isPending;
  const failure = create.error ?? update.error;
  const missing = placeholdersOf(form.url).filter(
    (name) => !form.params.some((param) => param.name === name),
  );

  const setParam = (index, patch) =>
    set({ params: form.params.map((param, i) => (i === index ? { ...param, ...patch } : param)) });
  const setHeader = (index, patch) =>
    set({ headers: form.headers.map((header, i) => (i === index ? { ...header, ...patch } : header)) });

  const save = () => {
    const body = {
      ...form,
      params: form.params.filter((param) => param.name.trim()),
      headers: form.headers.filter((header) => header.key.trim()),
      responsePath: form.responsePath.trim() || null,
    };
    const done = {
      onSuccess: () => {
        toast.success(item ? 'Saved' : 'Added — test it, then switch it on');
        onClose();
      },
    };
    if (item) update.mutate({ id: item.id, ...body }, done);
    else create.mutate(body, done);
  };

  return (
    <Dialog
      open
      side="right"
      size="lg"
      scrollBody
      dismissible={!busy}
      onClose={onClose}
      title={item ? `Edit ${item.name}` : 'Add a live API'}
      description="A GET request the agent may make. It is off until you switch it on."
      footer={
        <>
          <Button variant="secondary" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={busy || !form.name.trim() || !form.url.trim()} onClick={save}>
            {item ? 'Save' : 'Add API'}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {failure ? <FormError>{failure.message}</FormError> : null}
        <Field
          label="Name"
          value={form.name}
          maxLength={60}
          placeholder="Order status"
          onChange={(event) => set({ name: event.target.value })}
          data-autofocus
        />
        <div>
          <label htmlFor="live-description" className="block text-sm font-medium text-ink">
            When should the agent use it?
          </label>
          <textarea
            id="live-description"
            rows={3}
            maxLength={500}
            value={form.description}
            onChange={(event) => set({ description: event.target.value })}
            placeholder="Looks up the delivery status and expected date of an order, by its order number."
            className="mt-1.5 block w-full rounded-lg border border-line-strong bg-surface-raised px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-brand-500/40"
          />
          <p className="mt-1 text-xs text-ink-muted">
            The agent reads this to decide. Say what it returns and what it needs. For a users list: “Lists
            users with their names, emails and company details. Use for general user questions, a specific
            name, or follow-up questions. No parameters required.”
          </p>
        </div>
        <Field
          label="URL (GET)"
          value={form.url}
          maxLength={2000}
          placeholder="https://api.yourshop.com/orders/{{order_id}}"
          onChange={(event) => set({ url: event.target.value })}
          hint="Put {{name}} where a value goes. Other parameters are sent as ?name=value."
        />
        {missing.length ? (
          <div className="flex flex-wrap items-center gap-2 rounded-lg bg-warning-soft px-3 py-2 text-xs text-ink">
            The URL uses {missing.map((name) => `{{${name}}}`).join(', ')}.
            <Button
              size="sm"
              variant="secondary"
              onClick={() =>
                set({ params: [...form.params, ...missing.map((name) => ({ ...emptyParam(), name }))] })
              }
            >
              Add as parameters
            </Button>
          </div>
        ) : null}

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-ink">Parameters ({form.params.length}/10)</legend>
          <p className="text-xs text-ink-muted">
            Values the agent fills from the conversation. It asks the customer when a required one is missing.
          </p>
          {form.params.map((param, index) => (
            <div key={index} className="grid gap-2 rounded-lg border border-line p-3 sm:grid-cols-2">
              <Field
                label="Name"
                value={param.name}
                maxLength={40}
                placeholder="order_id"
                onChange={(event) =>
                  setParam(index, { name: event.target.value.replace(/[^a-zA-Z0-9_]/g, '') })
                }
              />
              <Field
                label="Example"
                value={param.example}
                maxLength={100}
                placeholder="A100"
                onChange={(event) => setParam(index, { example: event.target.value })}
              />
              <Field
                className="sm:col-span-2"
                label="What it is"
                value={param.description}
                maxLength={200}
                placeholder="The order number, like A100"
                onChange={(event) => setParam(index, { description: event.target.value })}
              />
              <div className="flex items-center justify-between sm:col-span-2">
                <label className="flex items-center gap-2 text-sm text-ink">
                  <input
                    type="checkbox"
                    checked={param.required}
                    onChange={(event) => setParam(index, { required: event.target.checked })}
                    className="accent-brand-600"
                  />
                  Required
                </label>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => set({ params: form.params.filter((_, i) => i !== index) })}
                >
                  Remove
                </Button>
              </div>
            </div>
          ))}
          <Button
            size="sm"
            variant="secondary"
            disabled={form.params.length >= 10}
            onClick={() => set({ params: [...form.params, emptyParam()] })}
          >
            <Plus className="size-4" aria-hidden="true" /> Add parameter
          </Button>
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-ink">Headers ({form.headers.length}/10)</legend>
          <p className="text-xs text-ink-muted">
            For an API key or token. Values are encrypted; a saved one shows masked — leave it to keep it.
          </p>
          {form.headers.map((header, index) => (
            <div key={index} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
              <Field
                label="Header"
                value={header.key}
                maxLength={100}
                placeholder="Authorization"
                onChange={(event) => setHeader(index, { key: event.target.value })}
              />
              <Field
                label="Value"
                type="password"
                autoComplete="off"
                value={header.value}
                maxLength={4000}
                placeholder="Bearer …"
                onChange={(event) => setHeader(index, { value: event.target.value })}
              />
              <Button
                variant="ghost"
                aria-label={`Remove header ${index + 1}`}
                onClick={() => set({ headers: form.headers.filter((_, i) => i !== index) })}
              >
                <Trash2 className="size-4 text-danger" aria-hidden="true" />
              </Button>
            </div>
          ))}
          <Button
            size="sm"
            variant="secondary"
            disabled={form.headers.length >= 10}
            onClick={() => set({ headers: [...form.headers, { key: '', value: '' }] })}
          >
            <Plus className="size-4" aria-hidden="true" /> Add header
          </Button>
        </fieldset>

        <Field
          label="Read only this part of the response (optional)"
          value={form.responsePath}
          maxLength={200}
          placeholder="data.order"
          onChange={(event) => set({ responsePath: event.target.value })}
          hint="A dotted path into the JSON. Keeps internal fields away from the agent."
        />
      </div>
    </Dialog>
  );
}

function TestDialog({ agentId, item, onClose }) {
  const test = useTestLiveApi(agentId);
  const update = useUpdateLiveApi(agentId);
  const [enabled, setEnabled] = useState(item.enabled);
  const [question, setQuestion] = useState('');
  const [values, setValues] = useState(() =>
    Object.fromEntries(item.params.map((param) => [param.name, param.example ?? ''])),
  );
  const result = test.data;

  return (
    <Dialog
      open
      size="lg"
      scrollBody
      onClose={onClose}
      title={`Test ${item.name}`}
      description="Checks the connection and previews the evidence. This test does not enable the API or test AI routing."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button disabled={test.isPending} onClick={() => test.mutate({ id: item.id, values, question })}>
            <Play className="size-4" aria-hidden="true" /> {test.isPending ? 'Calling…' : 'Run test'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field
          label="Preview for a question (optional)"
          value={question}
          maxLength={2000}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder="Tell me about Clementina DuBuque"
          hint="For list responses, previews the records relevant to your question. It does not add query parameters to the API."
        />
        {item.params.length ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {item.params.map((param) => (
              <Field
                key={param.name}
                label={`${param.name}${param.required ? ' *' : ''}`}
                value={values[param.name] ?? ''}
                maxLength={200}
                placeholder={param.description}
                onChange={(event) => setValues({ ...values, [param.name]: event.target.value })}
              />
            ))}
          </div>
        ) : (
          <p className="text-sm text-ink-muted">This API takes no parameters.</p>
        )}
        {test.error ? <FormError>{test.error.message}</FormError> : null}
        {update.error ? <FormError>{update.error.message}</FormError> : null}
        {result ? (
          <div className="space-y-3" aria-live="polite">
            <p className="flex flex-wrap items-center gap-2 text-sm">
              {result.ok ? (
                <CircleCheck className="size-4 text-success" aria-hidden="true" />
              ) : (
                <CircleX className="size-4 text-danger" aria-hidden="true" />
              )}
              <span className="font-medium text-ink">{result.status ?? 'No response'}</span>
              <span className="text-ink-muted">in {result.durationMs} ms</span>
              {result.error ? <span className="text-danger">{result.error}</span> : null}
            </p>
            <p className="break-all font-mono text-xs text-ink-subtle">{result.request?.url}</p>
            {result.ok ? (
              <div className="rounded-lg border border-line p-3 text-sm text-ink">
                <p>
                  {enabled
                    ? 'Enabled for this agent. Next, verify the complete answer in Playground.'
                    : 'Connection succeeded. This API is still disabled for Playground and customer conversations.'}
                </p>
                {!enabled ? (
                  <Button
                    className="mt-3"
                    disabled={update.isPending}
                    onClick={() =>
                      update.mutate({ id: item.id, enabled: true }, { onSuccess: () => setEnabled(true) })
                    }
                  >
                    Enable for this agent
                  </Button>
                ) : null}
                {enabled ? (
                  <Link
                    className="mt-2 block text-link underline"
                    to={`/app/playground?agent=${encodeURIComponent(agentId)}`}
                  >
                    Ask this agent in Playground
                  </Link>
                ) : null}
              </div>
            ) : null}
            {result.context?.recordsReceived !== undefined ? (
              <p className="text-xs text-ink-muted">
                Showing {result.context.recordsIncluded} of {result.context.recordsReceived} records received
                in this response.
                {result.context.partial
                  ? ' Partial evidence: narrow the question or configure a filtered endpoint for larger datasets.'
                  : ''}
              </p>
            ) : null}
            {result.text ? (
              <div>
                <p className="text-xs font-medium text-ink">What the agent reads</p>
                <pre className="mt-1 max-h-64 overflow-auto whitespace-pre-wrap rounded-lg bg-surface-sunken p-3 font-mono text-xs text-ink">
                  {result.text}
                </pre>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </Dialog>
  );
}
