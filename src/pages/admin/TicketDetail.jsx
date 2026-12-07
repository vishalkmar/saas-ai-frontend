import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Lock } from 'lucide-react';

import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '@/components/ui/Card.jsx';
import { FormError } from '@/components/ui/Field.jsx';
import { ErrorState, LoadingState } from '@/components/ui/states.jsx';
import { STATUS_TONES } from '@/components/ui/status-tones.js';
import {
  PRIORITIES,
  SLA_LABELS,
  SLA_TONES,
  useAssignees,
  useStaffReply,
  useStaffTicket,
  useUpdateTicket,
} from '@/lib/api/support.js';
import { formatDateTime, formatEnum } from '@/lib/format.js';
import { useCan } from '@/lib/permissions.js';

/**
 * One ticket, for staff (modules 31.02, 31.04, 31.07).
 *
 * The reply box defaults to a **public** reply, because that is what the
 * customer is waiting for; an internal note is a deliberate switch, and the
 * button says which one is about to happen. Notes are shown with a lock and a
 * different background, so nobody mistakes one for something the customer saw.
 */

const STATUSES = ['OPEN', 'IN_PROGRESS', 'WAITING_ON_CUSTOMER', 'RESOLVED', 'CLOSED'];

export function TicketDetail() {
  const { id } = useParams();
  const { data: ticket, isLoading, isError, error, refetch } = useStaffTicket(id);
  const can = useCan();

  if (isLoading) return <LoadingState label="Loading the ticket…" />;
  if (isError) return <ErrorState error={error} onRetry={refetch} />;

  return (
    <div className="space-y-6">
      <Link
        to="/admin/tickets"
        className="inline-flex items-center gap-1 text-sm text-ink-muted hover:text-ink"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Queue
      </Link>

      <header>
        <p className="text-sm text-ink-subtle">
          {ticket.number} · {ticket.tenant.name} · raised by {ticket.raisedBy?.name ?? 'unknown'}
          {ticket.raisedBy?.email ? ` <${ticket.raisedBy.email}>` : ''}
        </p>
        <h1 className="mt-1 flex flex-wrap items-center gap-2 text-2xl font-semibold text-ink">
          {ticket.subject}
          <Badge tone={STATUS_TONES[ticket.status] ?? 'neutral'}>{formatEnum(ticket.status)}</Badge>
          <Badge tone={SLA_TONES[ticket.sla.state]}>{SLA_LABELS[ticket.sla.state]}</Badge>
        </h1>
        {ticket.sla.dueAt ? (
          <p className="mt-1 text-sm text-ink-muted">
            {ticket.sla.phase === 'first_response' ? 'First response' : 'Resolution'} due{' '}
            {formatDateTime(ticket.sla.dueAt)}
          </p>
        ) : null}
      </header>

      <div className="grid gap-6 lg:grid-cols-[1fr_18rem]">
        <div className="space-y-4">
          <ol className="space-y-3" aria-label="Conversation">
            <Entry
              author={ticket.raisedBy?.name ?? 'Customer'}
              at={ticket.createdAt}
              body={ticket.description}
            />
            {ticket.messages.map((m) => (
              <Entry key={m.id} author={m.author} at={m.createdAt} body={m.body} internal={m.internal} />
            ))}
          </ol>
          {ticket.status === 'CLOSED' ? (
            <p className="text-sm text-ink-muted">This ticket is closed.</p>
          ) : null}
          {ticket.status !== 'CLOSED' && can('tickets:reply') ? <ReplyBox ticket={ticket} /> : null}
        </div>

        <Sidebar ticket={ticket} />
      </div>
    </div>
  );
}

function Entry({ author, at, body, internal = false }) {
  return (
    <li>
      <Card className={internal ? 'border-warning/50 bg-warning-soft' : ''}>
        <CardBody className="space-y-1">
          <p className="flex items-center gap-1.5 text-xs text-ink-subtle">
            {internal ? <Lock className="size-3" aria-label="Internal note" /> : null}
            <span className="font-medium text-ink">{author}</span> · {formatDateTime(at)}
            {internal ? ' · internal note, not visible to the customer' : ''}
          </p>
          <p className="whitespace-pre-wrap text-sm text-ink">{body}</p>
        </CardBody>
      </Card>
    </li>
  );
}

function ReplyBox({ ticket }) {
  const reply = useStaffReply(ticket.id);
  const [text, setText] = useState('');
  const [internal, setInternal] = useState(false);
  const [status, setStatus] = useState('');

  const send = (event) => {
    event.preventDefault();
    reply.mutate(
      { body: text.trim(), internal, ...(status ? { status } : {}) },
      {
        onSuccess: () => {
          setText('');
          setStatus('');
        },
      },
    );
  };

  return (
    <form className="space-y-3" onSubmit={send} aria-label="Reply">
      {reply.isError ? <FormError>{reply.error.message}</FormError> : null}
      <textarea
        aria-label="Message"
        rows={5}
        value={text}
        onChange={(e) => setText(e.target.value)}
        className={`block w-full rounded-lg border px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-500/40 ${internal ? 'border-warning bg-warning-soft' : 'border-line-strong bg-surface-raised'}`}
      />
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" checked={internal} onChange={(e) => setInternal(e.target.checked)} />
          Internal note
        </label>
        <select
          aria-label="Then set status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-lg border border-line-strong bg-surface-raised px-3 py-1.5 text-sm text-ink"
        >
          <option value="">Keep status</option>
          <option value="WAITING_ON_CUSTOMER">Then: waiting on customer</option>
          <option value="RESOLVED">Then: resolved</option>
        </select>
        <Button type="submit" disabled={!text.trim() || reply.isPending}>
          {internal ? 'Add internal note' : 'Send to customer'}
        </Button>
      </div>
    </form>
  );
}

function Sidebar({ ticket }) {
  const update = useUpdateTicket(ticket.id);
  const assignees = useAssignees();
  // Without tickets:update the details are for reading (Phase 40.4).
  const locked = !useCan()('tickets:update');

  const set = (patch) => update.mutate(patch);

  return (
    <Card role="region" aria-label="Ticket details">
      <CardHeader title="Details" />
      <CardBody className="space-y-4 text-sm">
        {update.isError ? <FormError>{update.error.message}</FormError> : null}

        <label className="block">
          <span className="mb-1 block font-medium text-ink">Status</span>
          <select
            aria-label="Status"
            value={ticket.status}
            disabled={ticket.status === 'CLOSED' || locked}
            onChange={(e) => set({ status: e.target.value })}
            className="w-full rounded-lg border border-line-strong bg-surface-raised px-3 py-2 text-ink"
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {formatEnum(s)}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="mb-1 block font-medium text-ink">Priority</span>
          <select
            aria-label="Priority"
            value={ticket.priority}
            disabled={locked}
            onChange={(e) => set({ priority: e.target.value })}
            className="w-full rounded-lg border border-line-strong bg-surface-raised px-3 py-2 text-ink"
          >
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {formatEnum(p)}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="mb-1 block font-medium text-ink">Owner</span>
          <select
            aria-label="Owner"
            value={ticket.assignedTo?.id ?? ''}
            disabled={locked}
            onChange={(e) => set({ assignedToId: e.target.value || null })}
            className="w-full rounded-lg border border-line-strong bg-surface-raised px-3 py-2 text-ink"
          >
            <option value="">Unassigned</option>
            {(assignees.data ?? []).map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>

        <dl className="space-y-1 text-xs text-ink-muted">
          <div>
            <dt className="inline">Tier: </dt>
            <dd className="inline">{ticket.slaTier === 'priority' ? 'Priority support' : 'Standard'}</dd>
          </div>
          {ticket.targets ? (
            <div>
              <dt className="inline">Targets: </dt>
              <dd className="inline">
                first response {ticket.targets.firstResponseHours} h, resolution{' '}
                {ticket.targets.resolutionHours} h
              </dd>
            </div>
          ) : null}
          <div>
            <dt className="inline">First response: </dt>
            <dd className="inline">
              {ticket.firstResponseAt ? formatDateTime(ticket.firstResponseAt) : 'not yet'}
            </dd>
          </div>
        </dl>
      </CardBody>
    </Card>
  );
}
