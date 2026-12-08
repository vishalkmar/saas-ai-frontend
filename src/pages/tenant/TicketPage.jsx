import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody } from '@/components/ui/Card.jsx';
import { FormError } from '@/components/ui/Field.jsx';
import { ErrorState, LoadingState } from '@/components/ui/states.jsx';
import { STATUS_TONES } from '@/components/ui/status-tones.js';
import { expectation, useCloseTicket, useMyTicket, useReplyToTicket } from '@/lib/api/support.js';
import { formatDateTime, formatEnum } from '@/lib/format.js';
import { useCan } from '@/lib/permissions.js';

/**
 * One ticket, as the customer sees it (module 31.05): the original problem,
 * the public thread, and a reply box. Internal staff notes are not part of
 * what this screen is sent, so there is nothing here to hide.
 */
export function TicketPage() {
  const mayReply = useCan()('support:create');
  const { id } = useParams();
  const { data: ticket, isLoading, isError, error, refetch } = useMyTicket(id);

  if (isLoading) return <LoadingState label="Loading the ticket…" />;
  if (isError) return <ErrorState error={error} onRetry={refetch} />;

  const closed = ticket.status === 'CLOSED';

  return (
    <div className="space-y-6">
      <Link
        to="/app/support"
        className="inline-flex items-center gap-1 text-sm text-ink-muted hover:text-ink"
      >
        <ArrowLeft className="size-4" aria-hidden />
        All tickets
      </Link>

      <header>
        <p className="text-sm text-ink-subtle">
          {ticket.number} · {formatEnum(ticket.priority)} priority
        </p>
        <h1 className="mt-1 flex flex-wrap items-center gap-2 text-2xl font-semibold text-ink">
          {ticket.subject}
          <Badge tone={STATUS_TONES[ticket.status] ?? 'neutral'}>{ticket.statusLabel}</Badge>
        </h1>
        <p className="mt-1 text-sm text-ink-muted">{expectation(ticket)}</p>
      </header>

      <ol className="space-y-3" aria-label="Conversation">
        <Message author={ticket.raisedBy ?? 'Your team'} at={ticket.createdAt} body={ticket.description} />
        {ticket.messages.map((m) => (
          <Message key={m.id} author={m.author} at={m.createdAt} body={m.body} fromSupport={m.fromSupport} />
        ))}
      </ol>

      {closed ? (
        <p className="text-sm text-ink-muted">
          This ticket is closed. If the problem is back, raise a new ticket and mention {ticket.number}.
        </p>
      ) : null}
      {!closed && mayReply ? <Reply ticket={ticket} /> : null}
    </div>
  );
}

function Message({ author, at, body, fromSupport = false }) {
  return (
    <li>
      <Card className={fromSupport ? 'border-brand-500/40' : ''}>
        <CardBody className="space-y-1">
          <p className="text-xs text-ink-subtle">
            <span className="font-medium text-ink">{author}</span> · {formatDateTime(at)}
          </p>
          <p className="whitespace-pre-wrap text-sm text-ink">{body}</p>
        </CardBody>
      </Card>
    </li>
  );
}

function Reply({ ticket }) {
  const reply = useReplyToTicket(ticket.id);
  const close = useCloseTicket(ticket.id);
  const [text, setText] = useState('');

  const send = (event) => {
    event.preventDefault();
    reply.mutate(text.trim(), { onSuccess: () => setText('') });
  };

  return (
    <form className="space-y-3" onSubmit={send} aria-label="Reply">
      {reply.isError ? <FormError>{reply.error.message}</FormError> : null}
      <label htmlFor="ticket-reply" className="block text-sm font-medium text-ink">
        {ticket.status === 'RESOLVED' ? 'Not fixed? Reply to reopen it' : 'Reply'}
      </label>
      <textarea
        id="ticket-reply"
        rows={4}
        value={text}
        onChange={(e) => setText(e.target.value)}
        className="block w-full rounded-lg border border-line-strong bg-surface-raised px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-500/40"
      />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={!text.trim() || reply.isPending}>
          {reply.isPending ? 'Sending…' : 'Send reply'}
        </Button>
        <Button type="button" variant="secondary" onClick={() => close.mutate()} disabled={close.isPending}>
          This is sorted — close the ticket
        </Button>
      </div>
    </form>
  );
}
