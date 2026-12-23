import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Download } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { RankedBars } from '@/components/charts/UsageCharts.jsx';
import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '@/components/ui/Card.jsx';
import { DataTable } from '@/components/ui/DataTable.jsx';
import { Dialog } from '@/components/ui/Dialog.jsx';
import { Field, FormError } from '@/components/ui/Field.jsx';
import { PageHeader } from '@/components/ui/PageHeader.jsx';
import { Tabs } from '@/components/ui/Tabs.jsx';
import { useConfirm, useToast } from '@/components/ui/feedback.jsx';
import { ChartCard, MeterList, StatTile, formatUsed } from '@/components/usage/UsageBits.jsx';
import { api } from '@/lib/api-client.js';
import { downloadFile } from '@/lib/api/billing.js';
import { formatBytes, formatDate, money } from '@/lib/format.js';
import { formatCount } from '@/lib/format-usage.js';
import { useCan } from '@/lib/permissions.js';

/**
 * Platform usage (Phase 48.17, staff): every workspace's plan, revenue, AI
 * cost and margin, what they use and store, sudden growth, and stored files
 * no record accounts for. Opening a workspace shows its limits, where staff
 * with limit rights can set or remove an override.
 */
const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'workspaces', label: 'Workspaces' },
  { id: 'files', label: 'Unaccounted files' },
];

export function PlatformUsagePage() {
  const [tab, setTab] = useState('overview');
  const [open, setOpen] = useState(null);
  const toast = useToast();
  const overview = useQuery({
    queryKey: ['admin', 'platform-usage'],
    queryFn: ({ signal }) => api.get('/admin/platform-usage', { signal }),
    select: (payload) => payload.data,
  });

  const exportCsv = async () => {
    try {
      await downloadFile(
        '/admin/platform-usage/export.csv',
        `platform-usage-${new Date().toISOString().slice(0, 10)}.csv`,
      );
    } catch (error) {
      toast.error(error.message, { error });
    }
  };

  return (
    <div>
      <PageHeader
        title="Platform Usage"
        description="Plans, revenue, AI cost and what every workspace uses — last 30 days."
        actions={
          <Button variant="secondary" onClick={exportCsv}>
            <Download className="size-4" aria-hidden="true" /> Export CSV
          </Button>
        }
      />
      <Tabs tabs={TABS} value={tab} onChange={setTab} label="Platform usage sections">
        {tab === 'overview' ? <OverviewTab query={overview} /> : null}
        {tab === 'workspaces' ? <WorkspacesTab query={overview} onOpen={setOpen} /> : null}
        {tab === 'files' ? <FilesTab /> : null}
      </Tabs>
      {open ? <WorkspaceDialog workspace={open} onClose={() => setOpen(null)} /> : null}
    </div>
  );
}

function OverviewTab({ query }) {
  if (query.isPending) return <p className="py-8 text-sm text-ink-muted">Loading…</p>;
  if (query.isError) return <FormError>{query.error.message}</FormError>;
  const { totals, plans, top } = query.data;
  const margin = totals.mrrMinor - totals.costMinor;
  const tops = [
    ['messages', 'Most messages', formatCount],
    ['storageBytes', 'Most storage', formatBytes],
    ['apiCalls', 'Most API calls', formatCount],
    ['costMinor', 'Highest AI cost', (value) => money(value)],
  ];
  return (
    <div className="space-y-6 pt-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label="Workspaces"
          value={formatCount(totals.workspaces)}
          hint={`${formatCount(totals.paying)} paying`}
        />
        <StatTile
          label="Monthly revenue"
          value={money(totals.mrrMinor)}
          hint="Active subscriptions, yearly ÷ 12"
        />
        <StatTile label="AI cost, 30 days" value={money(totals.costMinor)} hint={`Margin ${money(margin)}`} />
        <StatTile
          label="Storage"
          value={formatBytes(totals.storageBytes)}
          hint={`${formatCount(totals.messages)} messages · ${formatCount(totals.apiCalls)} API calls`}
        />
      </div>
      {totals.anomalies > 0 ? (
        <p className="flex items-center gap-2 rounded-lg border border-line bg-surface-sunken px-3 py-2 text-sm text-ink">
          <AlertTriangle className="size-4 text-warning" aria-hidden="true" />
          {totals.anomalies} workspace{totals.anomalies === 1 ? '' : 's'} sent over 3× their usual daily
          messages in the last 24 hours. See Workspaces.
        </p>
      ) : null}
      <Card className="overflow-hidden">
        <CardHeader title="Plans" description="Who is on what, and what each plan brings in a month." />
        <DataTable
          caption="Plans"
          rows={plans}
          rowKey={(row) => row.id}
          empty={{ title: 'No plans' }}
          columns={[
            {
              key: 'name',
              header: 'Plan',
              render: (row) => (
                <span className="font-medium">
                  {row.name}
                  {row.isActive ? '' : ' (archived)'}
                </span>
              ),
            },
            {
              key: 'subs',
              header: 'Subscribers',
              sortValue: (row) => row.subscribers,
              render: (row) => formatCount(row.subscribers),
            },
            {
              key: 'mrr',
              header: 'Revenue / month',
              sortValue: (row) => row.mrrMinor,
              render: (row) => money(row.mrrMinor),
            },
          ]}
        />
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        {tops.map(([key, title, format]) => {
          const rows = top[key].map((row) => ({ key: row.id, label: row.name, value: row.value }));
          return (
            <ChartCard
              key={key}
              title={title}
              description="Top five workspaces"
              chart={
                rows.length ? (
                  <RankedBars rows={rows} formatValue={format} ariaLabel={title} />
                ) : (
                  <p className="text-sm text-ink-muted">Nothing yet.</p>
                )
              }
              table={
                <table className="w-full text-sm">
                  <caption className="sr-only">{title}</caption>
                  <thead>
                    <tr className="text-left text-ink-muted">
                      <th className="py-1 font-medium">Workspace</th>
                      <th className="py-1 text-right font-medium">Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row.key} className="border-t border-line">
                        <td className="py-1">{row.label}</td>
                        <td className="py-1 text-right tabular-nums">{format(row.value)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              }
            />
          );
        })}
      </div>
    </div>
  );
}

function WorkspacesTab({ query, onOpen }) {
  const [onlyFlagged, setOnlyFlagged] = useState(false);
  const rows = (query.data?.workspaces ?? []).filter((row) => !onlyFlagged || row.anomaly);
  return (
    <div className="space-y-3 pt-4">
      <label className="flex items-center gap-2 text-sm text-ink">
        <input
          type="checkbox"
          checked={onlyFlagged}
          onChange={(event) => setOnlyFlagged(event.target.checked)}
        />
        Only sudden growth
      </label>
      <Card className="overflow-hidden">
        <DataTable
          caption="Workspaces"
          loading={query.isPending}
          error={query.isError ? query.error : null}
          onRetry={() => query.refetch()}
          rows={rows}
          rowKey={(row) => row.id}
          empty={{ title: onlyFlagged ? 'No sudden growth' : 'No workspaces' }}
          columns={[
            {
              key: 'name',
              header: 'Workspace',
              sortValue: (row) => row.name,
              render: (row) => (
                <button
                  type="button"
                  className="text-left font-medium text-link hover:underline"
                  onClick={() => onOpen(row)}
                >
                  {row.name}
                  <span className="block text-xs font-normal text-ink-subtle">
                    {row.plan?.name ?? 'No plan'} ·{' '}
                    {row.signupSource === 'self_serve' ? 'Signed up' : 'Contract'}
                  </span>
                </button>
              ),
            },
            {
              key: 'rev',
              header: 'Revenue / mo',
              sortValue: (row) => row.revenueMinor,
              render: (row) => money(row.revenueMinor),
            },
            {
              key: 'cost',
              header: 'AI cost',
              sortValue: (row) => row.costMinor,
              render: (row) => money(row.costMinor),
            },
            {
              key: 'margin',
              header: 'Margin',
              sortValue: (row) => row.marginMinor,
              render: (row) => (
                <span className={row.marginMinor < 0 ? 'font-medium text-danger' : ''}>
                  {money(row.marginMinor)}
                  {row.marginMinor < 0 ? ' (loss)' : ''}
                </span>
              ),
            },
            {
              key: 'msg',
              header: 'Messages',
              sortValue: (row) => row.messages,
              render: (row) => formatCount(row.messages),
            },
            {
              key: 'api',
              header: 'API calls',
              sortValue: (row) => row.apiCalls,
              render: (row) => formatCount(row.apiCalls),
            },
            {
              key: 'store',
              header: 'Storage',
              sortValue: (row) => row.storageBytes,
              render: (row) => formatBytes(row.storageBytes),
            },
            {
              key: 'flag',
              header: 'Growth',
              render: (row) =>
                row.anomaly ? (
                  <span
                    className="inline-flex items-center gap-1 text-sm text-ink"
                    title={`${formatCount(row.anomaly.messagesToday)} messages in 24 h vs ${formatCount(row.anomaly.dailyAverage)} a day`}
                  >
                    <AlertTriangle className="size-4 text-warning" aria-hidden="true" /> Sudden growth
                  </span>
                ) : (
                  <span className="text-ink-subtle">Normal</span>
                ),
            },
          ]}
        />
      </Card>
    </div>
  );
}

function WorkspaceDialog({ workspace, onClose }) {
  const [editing, setEditing] = useState(null);
  const mayEdit = useCan()('customers:manage_limits');
  const confirm = useConfirm();
  const toast = useToast();
  const queryClient = useQueryClient();
  const detail = useQuery({
    queryKey: ['admin', 'platform-usage', workspace.id],
    queryFn: ({ signal }) => api.get(`/admin/platform-usage/tenants/${workspace.id}`, { signal }),
    select: (payload) => payload.data,
  });
  const remove = useMutation({
    mutationFn: (key) => api.delete(`/admin/quota-requests/tenants/${workspace.id}/limits/${key}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'platform-usage', workspace.id] }),
  });

  const removeOverride = async (limit) => {
    const ok = await confirm({
      title: `Remove the ${limit.label.toLowerCase()} override?`,
      description: 'The workspace goes back to its plan’s limit at once.',
      confirmLabel: 'Remove override',
      destructive: true,
    });
    if (!ok) return;
    try {
      await remove.mutateAsync(limit.key);
      toast.success('Override removed.');
    } catch (error) {
      toast.error(error.message, { error });
    }
  };

  const limits = detail.data?.limits?.limits ?? [];
  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title={workspace.name}
      description={`${workspace.plan?.name ?? 'No plan'} · margin ${money(workspace.marginMinor)} over 30 days`}
    >
      {detail.isPending ? <p className="text-sm text-ink-muted">Loading…</p> : null}
      {detail.isError ? <FormError>{detail.error.message}</FormError> : null}
      {detail.data ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <StatTile label="Messages, 30 days" value={formatCount(workspace.messages)} />
            <StatTile label="API calls, 30 days" value={formatCount(workspace.apiCalls)} />
            <StatTile label="Storage" value={formatBytes(workspace.storageBytes)} />
          </div>
          {editing ? (
            <OverrideForm
              key={editing.key}
              tenantId={workspace.id}
              limit={editing}
              onClose={() => setEditing(null)}
            />
          ) : null}
          <Card>
            <CardHeader title="Limits" description="Plan limit or override, with use this month." />
            <CardBody>
              <MeterList
                limits={limits}
                renderActions={
                  mayEdit
                    ? (limit) => (
                        <>
                          {limit.override ? (
                            <span className="text-xs text-ink-muted">
                              Override
                              {limit.override.expiresAt
                                ? ` until ${formatDate(limit.override.expiresAt)}`
                                : ''}
                              {limit.override.expired ? ' (ended)' : ''}
                            </span>
                          ) : null}
                          <button
                            type="button"
                            className="text-link hover:underline"
                            onClick={() => setEditing(limit)}
                          >
                            Set override
                          </button>
                          {limit.override ? (
                            <button
                              type="button"
                              className="text-link hover:underline"
                              onClick={() => removeOverride(limit)}
                            >
                              Remove
                            </button>
                          ) : null}
                        </>
                      )
                    : undefined
                }
              />
            </CardBody>
          </Card>
          <Link to={`/admin/customers/${workspace.id}`} className="text-sm text-link hover:underline">
            Open the customer record
          </Link>
        </div>
      ) : null}
    </Dialog>
  );
}

const GB = 1024 ** 3;

function OverrideForm({ tenantId, limit, onClose }) {
  const bytes = limit.unit === 'bytes';
  const start = limit.override?.value ?? limit.value ?? 0;
  const [value, setValue] = useState(String(bytes ? Math.round((start / GB) * 10) / 10 : start));
  const [unlimited, setUnlimited] = useState(Boolean(limit.override?.unlimited));
  const [expiresAt, setExpiresAt] = useState('');
  const [reason, setReason] = useState('');
  const toast = useToast();
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: () =>
      api.put(`/admin/quota-requests/tenants/${tenantId}/limits/${limit.key}`, {
        ...(unlimited ? { unlimited: true } : { value: Math.round(Number(value) * (bytes ? GB : 1)) }),
        ...(expiresAt ? { expiresAt: new Date(expiresAt).toISOString() } : {}),
        reason,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'platform-usage', tenantId] });
      toast.success(`${limit.label} override saved.`);
      onClose();
    },
  });
  return (
    <Card>
      <CardHeader
        title={`Override: ${limit.label}`}
        description={`Now ${limit.unlimited ? 'unlimited' : formatUsed(limit.value, limit.unit)}.`}
      />
      <CardBody>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            save.mutate();
          }}
        >
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={unlimited}
              onChange={(event) => setUnlimited(event.target.checked)}
            />
            Unlimited
          </label>
          {!unlimited ? (
            <Field
              label={bytes ? 'Limit (GB)' : 'Limit'}
              type="number"
              min="0"
              step={bytes ? '0.1' : '1'}
              value={value}
              onChange={(event) => setValue(event.target.value)}
              required
            />
          ) : null}
          <Field
            label="Until (optional)"
            type="date"
            value={expiresAt}
            onChange={(event) => setExpiresAt(event.target.value)}
            hint="Leave empty to keep it until changed."
          />
          <Field
            label="Reason (kept in the audit log)"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            required
            minLength={3}
          />
          {save.isError ? <FormError>{save.error.message}</FormError> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.isPending || reason.trim().length < 3}>
              Save override
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
  );
}

function FilesTab() {
  const mayDelete = useCan()('customers:manage_limits');
  const confirm = useConfirm();
  const toast = useToast();
  const queryClient = useQueryClient();
  const files = useQuery({
    queryKey: ['admin', 'platform-usage', 'orphans'],
    queryFn: ({ signal }) => api.get('/admin/platform-usage/orphans', { signal }),
    select: (payload) => payload.data,
  });
  const remove = useMutation({
    mutationFn: (id) => api.delete(`/admin/platform-usage/orphans/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'platform-usage', 'orphans'] }),
  });

  const destroy = async (row) => {
    const ok = await confirm({
      title: 'Delete this file?',
      description: `${row.key} (${formatBytes(row.bytes)}). No record points to it. It is checked again before deleting, and this cannot be undone.`,
      confirmLabel: 'Delete file',
      destructive: true,
    });
    if (!ok) return;
    try {
      const result = await remove.mutateAsync(row.id);
      const data = result.data;
      if (data.removed) toast.success('File deleted.');
      else toast.info(data.reason ?? 'Already gone.');
    } catch (error) {
      toast.error(error.message, { error });
    }
  };

  return (
    <div className="space-y-3 pt-4">
      <p className="text-sm text-ink-muted">
        {files.data ? `${formatCount(files.data.count)} files, ${formatBytes(files.data.bytes)}, ` : ''}found
        by the nightly storage check with no record pointing to them. Nothing is deleted without you
        confirming here.
      </p>
      <Card className="overflow-hidden">
        <DataTable
          caption="Unaccounted files"
          loading={files.isPending}
          error={files.isError ? files.error : null}
          onRetry={() => files.refetch()}
          rows={files.data?.items}
          rowKey={(row) => row.id}
          empty={{ title: 'No unaccounted files', description: 'Every stored file belongs to a record.' }}
          columns={[
            {
              key: 'key',
              header: 'File',
              render: (row) => <span className="break-all font-mono text-xs">{row.key}</span>,
            },
            {
              key: 'size',
              header: 'Size',
              sortValue: (row) => row.bytes,
              render: (row) => formatBytes(row.bytes),
            },
            { key: 'where', header: 'Workspace', render: (row) => row.tenantName ?? '—' },
            { key: 'store', header: 'Store', render: (row) => <Badge>{row.provider}</Badge> },
            {
              key: 'seen',
              header: 'First seen',
              sortValue: (row) => row.firstSeen,
              render: (row) => formatDate(row.firstSeen),
            },
            ...(mayDelete
              ? [
                  {
                    key: 'act',
                    header: <span className="sr-only">Actions</span>,
                    render: (row) => (
                      <Button size="sm" variant="ghost" onClick={() => destroy(row)}>
                        Delete
                      </Button>
                    ),
                  },
                ]
              : []),
          ]}
        />
      </Card>
    </div>
  );
}
