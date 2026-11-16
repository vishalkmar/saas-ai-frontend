import { useState } from 'react';
import { Link } from 'react-router-dom';
import { LifeBuoy } from 'lucide-react';

import { Badge } from '@/components/ui/Badge.jsx';
import { Card, CardBody, StatTile } from '@/components/ui/Card.jsx';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/states.jsx';
import { STATUS_TONES } from '@/components/ui/status-tones.js';
import { PRIORITIES, SLA_LABELS, SLA_TONES, useTicketQueue } from '@/lib/api/support.js';
import { formatDateTime, formatEnum } from '@/lib/format.js';

/**
 * Support Tickets queue (module 31.04).
 *
 * Sorted by whichever SLA clock is running, soonest first, so the order of the
 * list is the order to work in: breached, then due soon, then the rest.
 * Tickets waiting on the customer have no running clock and sink to the bottom.
 */

const PRIORITY_TONES = { URGENT: 'danger', HIGH: 'warning' };

const VIEWS = [
  { key: 'active', label: 'Active' },
  { key: 'me', label: 'Mine' },
  { key: 'unassigned', label: 'Unassigned' },
  { key: 'breached', label: 'Breached' },
  { key: 'RESOLVED', label: 'Resolved' },
  { key: 'all', label: 'All' },
];

function filtersFor(view, priority) {
  const base = priority ? { priority } : {};
  if (view === 'me' || view === 'unassigned') return { ...base, assignee: view };
  if (view === 'breached') return { ...base, breached: 'true' };
  return { ...base, status: view };
}

export function TicketQueue() {
  const [view, setView] = useState('active');
  const [priority, setPriority] = useState('');
  const { data, isLoading, isError, error, refetch } = useTicketQueue(filtersFor(view, priority));

  if (isLoading) return <LoadingState label="Loading the queue…" />;
  if (isError) return <ErrorState error={error} onRetry={refetch} />;

  const tickets = data.data;
  const { byStatus, breached } = data.summary;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold text-ink">Support Tickets</h1>
        <p className="mt-1 text-sm text-ink-muted">Soonest-due first. Breached tickets are at the top.</p>
      </header>

      <div className="grid gap-4 sm:grid-cols-4">
        <StatTile label="Open" value={String(byStatus.OPEN ?? 0)} />
        <StatTile label="In progress" value={String(byStatus.IN_PROGRESS ?? 0)} />
        <StatTile label="Waiting on customer" value={String(byStatus.WAITING_ON_CUSTOMER ?? 0)} />
        <StatTile
          label="SLA breached"
          value={String(breached)}
          tone={breached > 0 ? 'negative' : 'default'}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2" role="toolbar" aria-label="Filter tickets">
        {VIEWS.map((v) => (
          <button
            key={v.key}
            type="button"
            aria-pressed={view === v.key}
            onClick={() => setView(v.key)}
            className={`rounded-full border px-3 py-1 text-sm ${view === v.key ? 'border-brand-500 bg-brand-500/10 text-ink' : 'border-line text-ink-muted'}`}
          >
            {v.label}
          </button>
        ))}
        <select
          aria-label="Priority"
          value={priority}
          onChange={(e) => setPriority(e.target.value)}
          className="ml-auto rounded-lg border border-line-strong bg-surface-raised px-3 py-1.5 text-sm text-ink"
        >
          <option value="">Any priority</option>
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {formatEnum(p)}
            </option>
          ))}
        </select>
      </div>

      <Card>
        <CardBody className="p-0">
          {tickets.length === 0 ? (
            <EmptyState icon={LifeBuoy} title="Nothing here" description="No tickets match this view." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">Support tickets</caption>
                <thead className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-subtle">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Ticket
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Customer
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Priority
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Status
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      SLA
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Owner
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {tickets.map((t) => (
                    <tr key={t.id} className="hover:bg-surface-sunken">
                      <td className="px-4 py-3">
                        <Link to={`/admin/tickets/${t.id}`} className="font-medium text-ink hover:underline">
                          {t.subject}
                        </Link>
                        <span className="block text-xs text-ink-subtle">
                          {t.number} · {t.slaTier === 'priority' ? 'Priority support · ' : ''}
                          {formatDateTime(t.createdAt)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-ink">{t.tenant.name}</td>
                      <td className="px-4 py-3">
                        <Badge tone={PRIORITY_TONES[t.priority] ?? 'neutral'}>{formatEnum(t.priority)}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={STATUS_TONES[t.status] ?? 'neutral'}>{formatEnum(t.status)}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={SLA_TONES[t.sla.state]}>{SLA_LABELS[t.sla.state]}</Badge>
                        {t.sla.dueAt ? (
                          <span className="block text-xs text-ink-subtle">{formatDateTime(t.sla.dueAt)}</span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-ink-muted">{t.assignedTo?.name ?? 'Unassigned'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
