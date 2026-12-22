import { useId } from 'react';
import { Check, Circle, PhoneCall } from 'lucide-react';

import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card } from '@/components/ui/Card.jsx';
import { DataTable } from '@/components/ui/DataTable.jsx';
import { EmptyState } from '@/components/ui/states.jsx';
import { CALL_STATUS, OUTCOMES, talkTime } from '@/lib/calling.js';
import { formatDateTime, formatEnum } from '@/lib/format.js';
import { useCan } from '@/lib/permissions.js';

/** The pieces every screen of the calling console shares (2026-12-21). */

export function CallStatus({ value }) {
  const spec = CALL_STATUS[value];
  return <Badge tone={spec?.tone}>{spec?.label ?? formatEnum(value)}</Badge>;
}

export function Outcome({ call }) {
  if (!call.outcome) return <span className="text-ink-subtle">—</span>;
  const spec = OUTCOMES[call.outcome];
  return (
    <span className="inline-flex items-center gap-1.5">
      <Badge tone={spec?.tone}>{spec?.label ?? formatEnum(call.outcome)}</Badge>
      <span className="text-xs text-ink-subtle">{call.outcomeBy === 'HUMAN' ? 'by your team' : 'by AI'}</span>
    </span>
  );
}

/** A labelled box for longer text, matching `Field`. */
export function TextArea({ label, hint, error, rows = 4, className = '', ...props }) {
  const id = useId();
  let describedBy;
  if (error) describedBy = `${id}-error`;
  else if (hint) describedBy = `${id}-hint`;
  return (
    <div className={className}>
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {label}
      </label>
      <textarea
        id={id}
        rows={rows}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={describedBy}
        className={`mt-1.5 block w-full rounded-lg border bg-surface-raised px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-brand-500/40 ${
          error ? 'border-danger' : 'border-line-strong'
        }`}
        {...props}
      />
      {error ? (
        <p id={`${id}-error`} role="alert" className="mt-1.5 text-sm text-danger">
          {error}
        </p>
      ) : null}
      {!error && hint ? (
        <p id={`${id}-hint`} className="mt-1.5 text-sm text-ink-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function Checkbox({ label, hint, ...props }) {
  const id = useId();
  return (
    <div className="flex items-start gap-2.5">
      <input
        id={id}
        type="checkbox"
        aria-describedby={hint ? `${id}-hint` : undefined}
        className="mt-0.5 size-4 rounded border-line-strong accent-brand-600"
        {...props}
      />
      <div>
        <label htmlFor={id} className="text-sm text-ink">
          {label}
        </label>
        {hint ? (
          <p id={`${id}-hint`} className="text-sm text-ink-muted">
            {hint}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/** Any screen of the console, before the agent exists. */
export function NoAgentYet() {
  const can = useCan();
  return (
    <Card>
      <EmptyState
        icon={PhoneCall}
        title="No calling agent yet"
        description="Create the AI that will phone people for you: its name, language, voice and what it should say. You can talk to it in your browser before it calls anybody."
        action={
          can('calling:manage') ? (
            <Button to="/app/calling/setup">Create the calling agent</Button>
          ) : (
            <p className="text-sm text-ink-muted">An Owner of this workspace can create it.</p>
          )
        }
      />
    </Card>
  );
}

/** What still stands between the agent and a real call. */
export function Checklist({ readiness }) {
  return (
    <ul className="space-y-3">
      {readiness.steps.map((step) => (
        <li key={step.key} className="flex items-start gap-3">
          {step.ok ? (
            <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
          ) : (
            <Circle className="mt-0.5 size-4 shrink-0 text-ink-subtle" aria-hidden="true" />
          )}
          <div>
            <p className={`text-sm ${step.ok ? 'text-ink-muted' : 'font-medium text-ink'}`}>
              {step.label}
              <span className="sr-only">{step.ok ? ' — done' : ' — not done yet'}</span>
            </p>
            {step.ok ? null : <p className="text-sm text-ink-muted">{step.help}</p>}
          </div>
        </li>
      ))}
    </ul>
  );
}

const PERSON = {
  key: 'person',
  header: 'Person',
  render: (call) => (
    <span>
      <span className="block font-medium">{call.contactName ?? 'Unknown'}</span>
      <span className="block text-xs text-ink-muted">{call.phone ?? 'Browser test'}</span>
    </span>
  ),
};

/** A time already past only means "as soon as a line is free". */
const dueText = (at) => (new Date(at) > new Date() ? `Due ${formatDateTime(at)}` : 'Not called yet');

const WHEN = {
  key: 'when',
  header: 'When',
  render: (call) => (
    <span className="text-ink-muted">
      {call.status === 'QUEUED' ? dueText(call.scheduledAt) : formatDateTime(call.startedAt ?? call.endedAt)}
    </span>
  ),
};

const CAMPAIGN = {
  key: 'from',
  header: 'Campaign',
  render: (call) => {
    if (call.direction === 'INBOUND') return 'They called';
    return call.campaign?.name ?? <span className="text-ink-subtle">Single call</span>;
  },
};

const RESULT = [
  { key: 'status', header: 'Call', render: (call) => <CallStatus value={call.status} /> },
  { key: 'length', header: 'Length', align: 'right', render: (call) => talkTime(call.durationSeconds) },
  { key: 'outcome', header: 'Result', render: (call) => <Outcome call={call} /> },
  {
    key: 'open',
    header: <span className="sr-only">Open</span>,
    align: 'right',
    render: (call) => (
      <Button size="sm" variant="secondary" to={`/app/calling/calls?call=${call.id}`}>
        Open
        <span className="sr-only"> call with {call.contactName ?? call.phone ?? 'unknown'}</span>
      </Button>
    ),
  },
];

/** Calls, as a table. A row opens on the Calls screen, where it can be read and marked. */
export function CallsTable({ calls, showCampaign = true, empty = { title: 'No calls yet' }, ...props }) {
  return (
    <DataTable
      columns={[PERSON, WHEN, ...(showCampaign ? [CAMPAIGN] : []), ...RESULT]}
      rows={calls}
      rowKey={(call) => call.id}
      empty={empty}
      {...props}
    />
  );
}
