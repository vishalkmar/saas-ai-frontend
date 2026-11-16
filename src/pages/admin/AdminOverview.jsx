import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { Link } from 'react-router-dom';

import { Badge } from '@/components/ui/Badge.jsx';
import { Card, CardHeader } from '@/components/ui/Card.jsx';
import { PageHeader } from '@/components/ui/PageHeader.jsx';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import { useAdminToday } from '@/lib/api/console.js';
import { useAuth } from '@/lib/auth-context.jsx';
import { money } from '@/lib/format.js';

/**
 * The admin console's home (Phase 36, module 36.02). It was a Phase 3
 * placeholder until now.
 *
 * One question: what needs a person today? Each member of staff sees the work
 * that is theirs — the API decides by role — with a count and a link
 * straight to it, urgent things first in colour. When there is nothing to do,
 * it says so instead of showing a wall of zeros.
 */

const SECTION_TITLES = {
  sales: 'Sales',
  customers: 'Customers',
  support: 'Support',
  finance: 'Money',
  system: 'System',
};

const ITEMS = {
  'leads.new': { label: 'New leads to contact', to: '/admin/leads' },
  'leads.followUpDue': { label: 'Follow-ups due', to: '/admin/leads' },
  'leads.unowned': { label: 'Leads nobody owns', to: '/admin/leads' },
  'tenants.pending': { label: 'Workspaces waiting to be activated', to: '/admin/customers' },
  'tickets.breached': { label: 'Tickets past their SLA', to: '/admin/tickets' },
  'tickets.unassigned': { label: 'Tickets nobody owns', to: '/admin/tickets' },
  'tickets.mine': { label: 'Tickets assigned to you', to: '/admin/tickets' },
  'invoices.overdue': { label: 'Overdue invoices', to: '/admin/payments' },
  'subscriptions.pastDue': { label: 'Subscriptions past due', to: '/admin/payments' },
  'jobs.failing': { label: 'Scheduled jobs failing', to: '/admin/settings' },
};

function Item({ item }) {
  const copy = ITEMS[item.key];
  if (!copy) return null;
  const alert = item.urgent && item.count > 0;
  return (
    <li>
      <Link
        to={copy.to}
        className="flex items-center gap-3 px-5 py-3 hover:bg-surface-sunken focus-visible:bg-surface-sunken"
      >
        <span
          className={`min-w-10 text-xl font-semibold tabular-nums ${
            alert ? 'text-danger' : item.count > 0 ? 'text-ink' : 'text-ink-subtle'
          }`}
        >
          {item.count}
        </span>
        <span className="flex-1 text-sm text-ink">
          {copy.label}
          {item.amountMinor > 0 ? (
            <span className="block text-xs text-ink-muted">{money(item.amountMinor)} outstanding</span>
          ) : null}
          {item.names?.length ? (
            <span className="block font-mono text-xs text-ink-muted">{item.names.join(', ')}</span>
          ) : null}
        </span>
        {alert ? <Badge tone="danger">Needs action</Badge> : null}
        <ArrowRight className="size-4 shrink-0 text-ink-subtle" aria-hidden="true" />
      </Link>
    </li>
  );
}

export function AdminOverview() {
  const { user } = useAuth();
  const today = useAdminToday();

  const header = (
    <PageHeader
      className="mb-2"
      title="Overview"
      description={`What needs a person today${user?.firstName ? `, ${user.firstName}` : ''}. Each line opens the screen where it is done.`}
      meta={
        today.data?.urgent ? (
          <Badge tone="danger">
            {today.data.urgent} {today.data.urgent === 1 ? 'thing needs' : 'things need'} action
          </Badge>
        ) : null
      }
    />
  );

  if (today.isLoading) {
    return (
      <div className="mx-auto max-w-6xl p-6">
        {header}
        <SkeletonRows rows={6} />
      </div>
    );
  }
  if (today.error) {
    return (
      <div className="mx-auto max-w-6xl p-6">
        {header}
        <ErrorState error={today.error} onRetry={today.refetch} />
      </div>
    );
  }

  const sections = today.data?.sections ?? [];
  const allClear = sections.every((section) => section.items.every((item) => item.count === 0));

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      {header}

      {allClear ? (
        <Card>
          <EmptyState
            icon={CheckCircle2}
            title="Nothing needs you right now"
            description="No leads waiting, no tickets past their SLA, nothing overdue. This page refreshes every minute."
          />
        </Card>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        {sections.map((section) => (
          <Card key={section.key} role="region" aria-labelledby={`today-${section.key}`}>
            <CardHeader
              title={<span id={`today-${section.key}`}>{SECTION_TITLES[section.key] ?? section.key}</span>}
            />
            <ul className="divide-y divide-line">
              {section.items.map((item) => (
                <Item key={item.key} item={item} />
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </div>
  );
}
