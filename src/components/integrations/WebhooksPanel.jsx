import { Check, Copy, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { useConfirm, useToast } from '@/components/ui/feedback.jsx';
import { Field, FormError } from '@/components/ui/Field.jsx';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import {
  useCreateWebhook,
  useDeleteWebhook,
  useRotateWebhookSecret,
  useTestWebhook,
  useUpdateWebhook,
  useWebhookEndpoints,
  useWebhookEvents,
} from '@/lib/api/webhooks.js';
import { formatDateTime } from '@/lib/format.js';

/**
 * Outgoing webhooks, inside the Integrations hub.
 *
 * The API (Phase 11) had no screen: a customer could only set one up with
 * curl. Here: add an endpoint and choose its events, see the signing secret
 * once, send a test, pause, rotate and remove — each irreversible step asks
 * first and says what it breaks.
 */

/** "billing.payment_succeeded" → group "billing", label "payment succeeded". */
const groupOf = (event) => event.split('.')[0];
const labelOf = (event) => event.split('.').slice(1).join('.').replace(/_/g, ' ');

function Secret({ secret, onDone }) {
  const [copied, setCopied] = useState(false);
  return (
    <div role="status" className="space-y-3 rounded-lg border border-warning/40 bg-warning-soft p-4">
      <p className="text-sm font-medium text-ink">Copy the signing secret now — it is not shown again.</p>
      <div className="flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-md bg-surface-raised px-2 py-1.5 font-mono text-xs text-ink">
          {secret}
        </code>
        <Button
          size="sm"
          variant="secondary"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(secret);
              setCopied(true);
            } catch {
              // Clipboard can be refused; the secret is selectable either way.
            }
          }}
        >
          {copied ? (
            <Check className="size-4" aria-hidden="true" />
          ) : (
            <Copy className="size-4" aria-hidden="true" />
          )}
          {copied ? 'Copied' : 'Copy'}
        </Button>
      </div>
      <p className="text-xs text-ink">
        Your server uses it to check that each delivery really came from us.{' '}
        <Link to="/docs/webhooks" className="text-link underline">
          How to verify, in eight languages
        </Link>
      </p>
      <Button size="sm" onClick={onDone}>
        I have saved it
      </Button>
    </div>
  );
}

function AddEndpoint({ events, onCreated, onCancel }) {
  const create = useCreateWebhook();
  const [url, setUrl] = useState('https://');
  const [chosen, setChosen] = useState([]);

  const groups = events.reduce((map, event) => {
    (map[groupOf(event)] ??= []).push(event);
    return map;
  }, {});

  const toggle = (event) =>
    setChosen((current) =>
      current.includes(event) ? current.filter((e) => e !== event) : [...current, event],
    );

  const submit = async (event) => {
    event.preventDefault();
    try {
      const result = await create.mutateAsync({ url: url.trim(), events: chosen });
      onCreated(result.data.secret);
    } catch {
      // Shown below.
    }
  };

  return (
    <form
      onSubmit={submit}
      className="space-y-4 rounded-lg border border-line p-4"
      aria-label="Add a webhook endpoint"
    >
      {create.isError ? <FormError>{create.error?.message}</FormError> : null}
      <Field
        label="Endpoint URL"
        type="url"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        hint="An HTTPS address on your server that accepts POST requests. Private and local addresses are refused."
        required
      />
      <fieldset>
        <legend className="mb-1 flex w-full items-center justify-between text-sm font-medium text-ink">
          Events to send
          <button
            type="button"
            className="text-xs font-normal text-link hover:underline"
            onClick={() => setChosen(chosen.length === events.length ? [] : [...events])}
          >
            {chosen.length === events.length ? 'Clear all' : 'Select all'}
          </button>
        </legend>
        <div className="max-h-60 space-y-3 overflow-y-auto rounded-lg border border-line p-3">
          {Object.entries(groups).map(([group, list]) => (
            <div key={group}>
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-subtle">{group}</p>
              <div className="grid gap-1 sm:grid-cols-2">
                {list.map((event) => (
                  <label key={event} className="flex items-center gap-2 text-sm text-ink">
                    <input type="checkbox" checked={chosen.includes(event)} onChange={() => toggle(event)} />
                    <span>{labelOf(event)}</span>
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>
      </fieldset>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel} disabled={create.isPending}>
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={create.isPending || chosen.length === 0 || !/^https?:\/\/.+/.test(url)}
        >
          Add endpoint
        </Button>
      </div>
    </form>
  );
}

function EndpointRow({ endpoint, onSecret }) {
  const update = useUpdateWebhook();
  const remove = useDeleteWebhook();
  const rotate = useRotateWebhookSecret();
  const test = useTestWebhook();
  const confirm = useConfirm();
  const toast = useToast();

  const run = async (action, done) => {
    try {
      const result = await action();
      if (done) toast.success(done);
      return result;
    } catch (error) {
      toast.error(error.message ?? 'That did not work.');
      return null;
    }
  };

  const sendTest = async () => {
    const result = await run(() => test.mutateAsync(endpoint.id));
    if (!result) return;
    const delivery = result.data;
    if (delivery.ok)
      {toast.success('Test delivered', { description: `Your endpoint answered ${delivery.responseStatus}.` });}
    else {
      toast.error('Test not delivered', {
        description: delivery.responseStatus
          ? `Your endpoint answered ${delivery.responseStatus}. It must answer 2xx.`
          : 'Your endpoint could not be reached.',
      });
    }
  };

  return (
    <li className="space-y-2 px-4 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <code className="min-w-0 flex-1 truncate text-sm text-ink">{endpoint.url}</code>
        <Badge tone={endpoint.isActive ? 'success' : 'neutral'}>
          {endpoint.isActive ? 'Active' : 'Paused'}
        </Badge>
      </div>
      <p className="text-xs text-ink-muted">
        {endpoint.events.length} {endpoint.events.length === 1 ? 'event' : 'events'} · secret …
        {endpoint.secretHint}
        {endpoint.lastDeliveryAt
          ? ` · last delivery ${formatDateTime(endpoint.lastDeliveryAt)}`
          : ' · nothing sent yet'}
        {endpoint.failureCount > 0 ? ` · ${endpoint.failureCount} failed in a row` : ''}
      </p>
      <div className="flex flex-wrap gap-1">
        <Button size="sm" variant="secondary" onClick={sendTest} disabled={test.isPending}>
          Send test
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() =>
            run(
              () => update.mutateAsync({ id: endpoint.id, isActive: !endpoint.isActive }),
              endpoint.isActive ? 'Paused — nothing is sent until you resume' : 'Resumed',
            )
          }
        >
          {endpoint.isActive ? 'Pause' : 'Resume'}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={async () => {
            const ok = await confirm({
              title: 'Rotate the signing secret?',
              description:
                'The current secret stops working immediately, so deliveries fail verification until your server has the new one.',
              confirmLabel: 'Rotate',
              destructive: true,
            });
            if (!ok) return;
            const result = await run(() => rotate.mutateAsync(endpoint.id));
            if (result?.data?.secret) onSecret(result.data.secret);
          }}
        >
          Rotate secret
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="text-danger"
          onClick={async () => {
            const ok = await confirm({
              title: 'Remove this endpoint?',
              description: `${endpoint.url} stops receiving events at once. Deliveries already queued are dropped.`,
              confirmLabel: 'Remove',
              destructive: true,
            });
            if (ok) run(() => remove.mutateAsync(endpoint.id), 'Endpoint removed');
          }}
        >
          Remove
        </Button>
      </div>
    </li>
  );
}

export function WebhooksPanel() {
  const endpoints = useWebhookEndpoints();
  const events = useWebhookEvents();
  const [adding, setAdding] = useState(false);
  const [secret, setSecret] = useState(null);

  if (endpoints.error?.status === 403) {
    return (
      <EmptyState
        title="For owners and developers"
        description="Webhooks send your workspace's events to your own servers, so only an owner or a developer can set them up."
      />
    );
  }
  if (endpoints.isLoading || events.isLoading) return <SkeletonRows rows={3} />;
  if (endpoints.error) return <ErrorState error={endpoints.error} onRetry={endpoints.refetch} />;

  const list = endpoints.data ?? [];

  return (
    <div className="space-y-4">
      {secret ? <Secret secret={secret} onDone={() => setSecret(null)} /> : null}

      {adding ? (
        <AddEndpoint
          events={events.data ?? []}
          onCancel={() => setAdding(false)}
          onCreated={(value) => {
            setAdding(false);
            setSecret(value);
          }}
        />
      ) : (
        <Button onClick={() => setAdding(true)}>
          <Plus className="size-4" aria-hidden="true" />
          Add endpoint
        </Button>
      )}

      {list.length === 0 && !adding ? (
        <p className="text-sm text-ink-muted">No endpoints yet. Add one to start receiving events.</p>
      ) : (
        <ul aria-label="Webhook endpoints" className="divide-y divide-line rounded-lg border border-line">
          {list.map((endpoint) => (
            <EndpointRow key={endpoint.id} endpoint={endpoint} onSecret={setSecret} />
          ))}
        </ul>
      )}
    </div>
  );
}
