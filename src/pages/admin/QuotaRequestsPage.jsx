import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card } from '@/components/ui/Card.jsx';
import { DataTable } from '@/components/ui/DataTable.jsx';
import { Dialog } from '@/components/ui/Dialog.jsx';
import { Field, FormError } from '@/components/ui/Field.jsx';
import { PageHeader } from '@/components/ui/PageHeader.jsx';
import { Select } from '@/components/ui/Select.jsx';
import { useToast } from '@/components/ui/feedback.jsx';
import { formatUsed } from '@/components/usage/UsageBits.jsx';
import { api } from '@/lib/api-client.js';
import { formatDate } from '@/lib/format.js';
import { useCan } from '@/lib/permissions.js';

/**
 * Limit requests (Phase 48.16, staff): workspaces asking for more, with what
 * they use now beside each request. Approving writes an override the workspace
 * sees at once; declining needs a reason the customer can act on.
 */
const STATUSES = [
  { value: 'PENDING', label: 'Waiting' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Declined' },
  { value: 'ALL', label: 'All' },
];
const MB = 1024 ** 2;

export function QuotaRequestsPage() {
  const [status, setStatus] = useState('PENDING');
  const [deciding, setDeciding] = useState(null);
  const mayDecide = useCan()('customers:manage_limits');
  const requests = useQuery({
    queryKey: ['admin', 'quota-requests', status],
    queryFn: ({ signal }) => api.get('/admin/quota-requests', { query: { status }, signal }),
    select: (payload) => payload.data,
  });

  return (
    <div>
      <PageHeader
        title="Limit Requests"
        description="Workspaces asking for more of one limit. Approving sets an override they see at once."
        actions={<Select label="Show" hideLabel value={status} onChange={(event) => setStatus(event.target.value)} options={STATUSES} />}
      />
      <Card className="overflow-hidden">
        <DataTable
          caption="Limit requests"
          loading={requests.isPending}
          error={requests.isError ? requests.error : null}
          onRetry={() => requests.refetch()}
          rows={requests.data}
          rowKey={(row) => row.id}
          empty={{ title: status === 'PENDING' ? 'Nothing waiting' : 'No requests', description: 'Requests appear here when a workspace asks for more.' }}
          columns={[
            {
              key: 'tenant',
              header: 'Workspace',
              render: (row) => (
                <Link to={`/admin/customers/${row.tenant.id}`} className="font-medium text-link hover:underline">
                  {row.tenant.name}
                  <span className="block text-xs font-normal text-ink-subtle">{row.plan?.name ?? 'No plan'}</span>
                </Link>
              ),
            },
            { key: 'limit', header: 'Limit', render: (row) => row.limitLabel },
            {
              key: 'ask',
              header: 'Asked',
              render: (row) => (
                <span>
                  {formatUsed(row.currentValue, row.unit)} → <strong>{formatUsed(row.requestedValue, row.unit)}</strong>
                  <span className="block max-w-xs text-xs text-ink-muted">{row.reason}</span>
                </span>
              ),
            },
            {
              key: 'usage',
              header: 'Uses now',
              render: (row) => (row.usage ? `${formatUsed(row.usage.used ?? 0, row.unit)}${row.usage.percentUsed !== null ? ` (${row.usage.percentUsed}%)` : ''}` : '—'),
            },
            { key: 'when', header: 'When', sortValue: (row) => row.createdAt, render: (row) => formatDate(row.createdAt) },
            {
              key: 'state',
              header: 'Status',
              render: (row) =>
                row.status === 'PENDING' && mayDecide ? (
                  <span className="flex gap-1">
                    <Button size="sm" onClick={() => setDeciding({ row, approve: true })}>
                      Approve
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setDeciding({ row, approve: false })}>
                      Decline
                    </Button>
                  </span>
                ) : (
                  <Badge>{row.status}</Badge>
                ),
            },
          ]}
        />
      </Card>
      {deciding ? <DecideDialog {...deciding} onClose={() => setDeciding(null)} /> : null}
    </div>
  );
}

function DecideDialog({ row, approve, onClose }) {
  const bytes = row.unit === 'bytes';
  const toInput = (value) => String(bytes ? Math.round((value / (1024 * MB)) * 10) / 10 : value);
  const [value, setValue] = useState(toInput(row.requestedValue));
  const [unlimited, setUnlimited] = useState(false);
  const [expiresAt, setExpiresAt] = useState('');
  const [note, setNote] = useState('');
  const toast = useToast();
  const queryClient = useQueryClient();
  const decide = useMutation({
    mutationFn: () =>
      approve
        ? api.post(`/admin/quota-requests/${row.id}/approve`, {
            ...(unlimited ? { unlimited: true } : { value: Math.round(Number(value) * (bytes ? 1024 * MB : 1)) }),
            ...(expiresAt ? { expiresAt: new Date(expiresAt).toISOString() } : {}),
            ...(note ? { note } : {}),
          })
        : api.post(`/admin/quota-requests/${row.id}/reject`, { note }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'quota-requests'] });
      toast.success(approve ? `${row.tenant.name}'s ${row.limitLabel.toLowerCase()} raised.` : 'Request declined.');
      onClose();
    },
  });

  return (
    <Dialog open onClose={onClose} title={`${approve ? 'Approve' : 'Decline'}: ${row.tenant.name}`}>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          decide.mutate();
        }}
      >
        <p className="text-sm text-ink-muted">
          {row.limitLabel}: has {formatUsed(row.currentValue, row.unit)}, asked for {formatUsed(row.requestedValue, row.unit)}.
        </p>
        {approve ? (
          <>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={unlimited} onChange={(event) => setUnlimited(event.target.checked)} />
              Unlimited
            </label>
            {!unlimited ? <Field label={bytes ? 'Grant (GB)' : 'Grant'} type="number" min="1" value={value} onChange={(event) => setValue(event.target.value)} required /> : null}
            <Field label="Until (optional)" type="date" value={expiresAt} onChange={(event) => setExpiresAt(event.target.value)} hint="Leave empty to keep it until changed." />
            <Field label="Note to the customer (optional)" value={note} onChange={(event) => setNote(event.target.value)} />
          </>
        ) : (
          <Field label="Why (the customer sees this)" value={note} onChange={(event) => setNote(event.target.value)} required />
        )}
        {decide.isError ? <FormError>{decide.error.message}</FormError> : null}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant={approve ? 'primary' : 'danger'} disabled={decide.isPending || (!approve && !note.trim())}>
            {approve ? 'Approve' : 'Decline'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
