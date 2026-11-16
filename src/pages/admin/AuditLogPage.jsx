import { useMemo, useState } from 'react';

import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody } from '@/components/ui/Card.jsx';
import { DataTable } from '@/components/ui/DataTable.jsx';
import { Dialog } from '@/components/ui/Dialog.jsx';
import { Field } from '@/components/ui/Field.jsx';
import { PageHeader } from '@/components/ui/PageHeader.jsx';
import { Select } from '@/components/ui/Select.jsx';
import { isForbidden, useAuditLog } from '@/lib/api/console.js';
import { formatDateTime } from '@/lib/format.js';
import { SuperAdminOnly } from './StaffPage.jsx';

/**
 * Security & Audit Log (Phase 36). Super Admin only.
 *
 * Every consequential action on the platform, newest first: who, what, to
 * which record, from where, and what it was before and after. The filters
 * answer the questions that bring somebody here — "who changed this
 * customer's plan?", "what did this person do yesterday?".
 */

/** Prefixes of the real action names (checked against the backend in Phase 36). */
const AREAS = [
  { value: '', label: 'Everything' },
  { value: 'auth.', label: 'Sign-in and passwords' },
  { value: 'staff.', label: 'Staff and roles' },
  { value: 'tenant.', label: 'Customers' },
  { value: 'lead.', label: 'Leads' },
  { value: 'contract.', label: 'Contracts' },
  { value: 'plan.', label: 'Plans' },
  { value: 'subscription.', label: 'Subscriptions' },
  { value: 'invoice.', label: 'Invoices' },
  { value: 'payment.', label: 'Payments' },
  { value: 'apikey.', label: 'API keys' },
  { value: 'webhook.', label: 'Webhooks' },
  { value: 'support.', label: 'Support' },
  { value: 'job.', label: 'Scheduled jobs' },
];

function ChangeDetail({ entry, onClose }) {
  return (
    <Dialog
      open={Boolean(entry)}
      onClose={onClose}
      size="lg"
      title={entry?.action ?? ''}
      description={
        entry ? `${formatDateTime(entry.createdAt)} · ${entry.actorEmail ?? entry.actorType}` : undefined
      }
      footer={
        <Button variant="secondary" onClick={onClose}>
          Done
        </Button>
      }
    >
      {entry ? (
        <div className="space-y-4">
          <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-ink-muted">Record</dt>
            <dd className="font-mono text-xs">
              {entry.entityType}
              {entry.entityId ? ` ${entry.entityId}` : ''}
            </dd>
            {entry.tenant ? (
              <>
                <dt className="text-ink-muted">Customer</dt>
                <dd>{entry.tenant.name}</dd>
              </>
            ) : null}
            {entry.reason ? (
              <>
                <dt className="text-ink-muted">Reason</dt>
                <dd>{entry.reason}</dd>
              </>
            ) : null}
            <dt className="text-ink-muted">From</dt>
            <dd className="font-mono text-xs">{entry.ipAddress ?? '—'}</dd>
            <dt className="text-ink-muted">Request</dt>
            <dd className="font-mono text-xs">{entry.requestId ?? '—'}</dd>
          </dl>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              ['Before', entry.before],
              ['After', entry.after],
            ].map(([label, value]) => (
              <div key={label}>
                <p className="mb-1 text-xs font-medium text-ink-muted">{label}</p>
                <pre className="max-h-64 overflow-auto rounded-lg bg-surface-sunken p-3 text-xs text-ink">
                  {value ? JSON.stringify(value, null, 2) : '—'}
                </pre>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </Dialog>
  );
}

export function AuditLogPage() {
  const [area, setArea] = useState('');
  const [actor, setActor] = useState('');
  const [applied, setApplied] = useState({});
  const [viewing, setViewing] = useState(null);

  const log = useAuditLog(applied);
  const rows = useMemo(() => log.data?.pages.flatMap((page) => page.data) ?? [], [log.data]);

  const apply = (event) => {
    event.preventDefault();
    setApplied({ ...(area ? { action: area } : {}), ...(actor.trim() ? { actor: actor.trim() } : {}) });
  };

  if (isForbidden(log.error)) {
    return (
      <div className="mx-auto max-w-6xl p-6">
        <PageHeader title="Security & Audit Log" description="Every consequential action on the platform." />
        <SuperAdminOnly what="read the audit log" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-6">
      <PageHeader
        className="mb-2"
        title="Security & Audit Log"
        description="Every consequential action on the platform — who did it, to what, and what changed. Newest first."
      />

      <Card>
        <CardBody>
          <form
            onSubmit={apply}
            className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
            aria-label="Filter the log"
          >
            <Select
              label="Area"
              value={area}
              onChange={(event) => setArea(event.target.value)}
              options={AREAS}
            />
            <Field
              label="Who"
              placeholder="Part of an email address"
              value={actor}
              onChange={(event) => setActor(event.target.value)}
            />
            <Button type="submit" variant="secondary">
              Apply
            </Button>
          </form>
        </CardBody>
      </Card>

      <Card>
        <DataTable
          caption="Audit log"
          loading={log.isLoading}
          error={log.error}
          onRetry={log.refetch}
          rows={rows}
          rowKey={(entry) => entry.id}
          empty={{
            title: 'Nothing matches',
            description: Object.keys(applied).length
              ? 'Try a wider area, or clear the name.'
              : 'Nothing has been recorded yet.',
          }}
          columns={[
            { key: 'createdAt', header: 'When', render: (entry) => formatDateTime(entry.createdAt) },
            {
              key: 'actor',
              header: 'Who',
              render: (entry) =>
                entry.actorEmail ?? <span className="text-ink-muted">{entry.actorType.toLowerCase()}</span>,
            },
            {
              key: 'action',
              header: 'What',
              render: (entry) => <code className="text-xs">{entry.action}</code>,
            },
            {
              key: 'entity',
              header: 'Record',
              render: (entry) => (
                <span className="text-ink-muted">
                  {entry.entityType}
                  {entry.tenant ? ` · ${entry.tenant.name}` : ''}
                </span>
              ),
            },
            {
              key: 'view',
              header: <span className="sr-only">Details</span>,
              align: 'right',
              render: (entry) => (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setViewing(entry)}
                  aria-label={`Details of ${entry.action}`}
                >
                  Details
                </Button>
              ),
            },
          ]}
        />
        {log.hasNextPage ? (
          <div className="border-t border-line p-3 text-center">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => log.fetchNextPage()}
              disabled={log.isFetchingNextPage}
            >
              {log.isFetchingNextPage ? 'Loading…' : 'Load older'}
            </Button>
          </div>
        ) : null}
      </Card>

      <ChangeDetail entry={viewing} onClose={() => setViewing(null)} />
    </div>
  );
}
