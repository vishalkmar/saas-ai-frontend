import { useState } from 'react';
import { Link } from 'react-router-dom';
import { LifeBuoy, Plus } from 'lucide-react';

import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '@/components/ui/Card.jsx';
import { Field, FormError } from '@/components/ui/Field.jsx';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/states.jsx';
import { STATUS_TONES } from '@/components/ui/status-tones.js';
import { expectation, PRIORITIES, useMyTickets, useRaiseTicket } from '@/lib/api/support.js';
import { formatDateTime, formatEnum } from '@/lib/format.js';
import { useCan } from '@/lib/permissions.js';

/**
 * Support (module 31.05) — raise a ticket, and the workspace's ticket history.
 *
 * What the customer most wants to know about an open ticket is *when they
 * will hear back*, so that is on every row: the first-response or resolution
 * deadline that is running, or "waiting on you" when the clock is ours to
 * restart.
 */

const PRIORITY_HELP = {
  URGENT: 'The agent is down or wrong for your customers right now',
  HIGH: 'Something you rely on is broken, with no workaround',
  NORMAL: 'Something is wrong but you can work around it, or a question',
  LOW: 'A request, or something that can wait',
};

const CATEGORIES = ['technical', 'billing', 'account', 'training', 'integrations', 'other'];

export function SupportPage() {
  const mayRaise = useCan()('support:create');
  const tickets = useMyTickets();
  const [raising, setRaising] = useState(false);

  if (tickets.isLoading) return <LoadingState label="Loading your tickets…" />;
  if (tickets.isError) return <ErrorState error={tickets.error} onRetry={tickets.refetch} />;

  const list = tickets.data ?? [];

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-ink">Support</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Ask the team for help. Everyone in your workspace can see these tickets.
          </p>
        </div>
        {raising || !mayRaise ? null : (
          <Button onClick={() => setRaising(true)}>
            <Plus className="size-4" aria-hidden />
            New ticket
          </Button>
        )}
      </header>

      {raising ? <RaiseForm onDone={() => setRaising(false)} /> : null}

      <Card role="region" aria-label="Your tickets">
        <CardHeader title="Tickets" description="Most recently updated first." />
        <CardBody className="p-0">
          {list.length === 0 ? (
            <EmptyState
              icon={LifeBuoy}
              title="No tickets yet"
              description="When you raise one, it appears here with its replies."
            />
          ) : (
            <ul className="divide-y divide-line">
              {list.map((ticket) => (
                <li key={ticket.id} className="px-4 py-3">
                  <Link to={`/app/support/${ticket.id}`} className="block hover:bg-surface-sunken">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink">
                      <span className="text-ink-subtle">{ticket.number}</span>
                      {ticket.subject}
                      <Badge tone={STATUS_TONES[ticket.status] ?? 'neutral'}>{ticket.statusLabel}</Badge>
                      {ticket.priority === 'URGENT' || ticket.priority === 'HIGH' ? (
                        <Badge tone="warning">{formatEnum(ticket.priority)}</Badge>
                      ) : null}
                    </p>
                    <p className="mt-1 text-xs text-ink-muted">
                      {expectation(ticket)} · {ticket.replies} {ticket.replies === 1 ? 'reply' : 'replies'} ·
                      updated {formatDateTime(ticket.updatedAt)}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  );
}

function RaiseForm({ onDone }) {
  const raise = useRaiseTicket();
  const [form, setForm] = useState({ subject: '', description: '', priority: 'NORMAL', category: '' });

  const submit = (event) => {
    event.preventDefault();
    raise.mutate(
      {
        subject: form.subject.trim(),
        description: form.description.trim(),
        priority: form.priority,
        ...(form.category ? { category: form.category } : {}),
      },
      { onSuccess: onDone },
    );
  };

  const ready = form.subject.trim().length >= 5 && form.description.trim().length >= 10;

  return (
    <Card role="region" aria-label="New ticket">
      <CardHeader title="New ticket" description="Tell us what you expected and what happened instead." />
      <CardBody>
        <form className="space-y-4" onSubmit={submit}>
          {raise.isError ? <FormError>{raise.error.message}</FormError> : null}

          <Field
            label="Subject"
            value={form.subject}
            maxLength={160}
            onChange={(e) => setForm({ ...form, subject: e.target.value })}
          />

          <div>
            <label htmlFor="ticket-description" className="block text-sm font-medium text-ink">
              What is happening?
            </label>
            <textarea
              id="ticket-description"
              rows={5}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="mt-1.5 block w-full rounded-lg border border-line-strong bg-surface-raised px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-500/40"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-ink">Priority</span>
              <select
                aria-label="Priority"
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
                className="w-full rounded-lg border border-line-strong bg-surface-raised px-3 py-2 text-sm text-ink"
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {formatEnum(p)}
                  </option>
                ))}
              </select>
              <span className="mt-1 block text-xs text-ink-muted">{PRIORITY_HELP[form.priority]}</span>
            </label>

            <label className="block text-sm">
              <span className="mb-1 block font-medium text-ink">Area</span>
              <select
                aria-label="Area"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full rounded-lg border border-line-strong bg-surface-raised px-3 py-2 text-sm text-ink"
              >
                <option value="">Not sure</option>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {formatEnum(c)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex gap-2">
            <Button type="submit" disabled={!ready || raise.isPending}>
              {raise.isPending ? 'Sending…' : 'Raise ticket'}
            </Button>
            <Button type="button" variant="ghost" onClick={onDone}>
              Cancel
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
  );
}
