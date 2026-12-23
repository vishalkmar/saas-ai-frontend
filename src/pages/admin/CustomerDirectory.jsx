import { Search } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { Badge } from '@/components/ui/Badge.jsx';
import { Card } from '@/components/ui/Card.jsx';
import { DataTable } from '@/components/ui/DataTable.jsx';
import { PageHeader } from '@/components/ui/PageHeader.jsx';
import { TENANT_STATUSES, useTenants } from '@/lib/api/tenants.js';
import { formatDate, money } from '@/lib/format.js';

/** The customer directory (spec §2, Admin Portal). */
export function CustomerDirectory() {
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState({});
  const tenants = useTenants(filters);

  const pendingCount = tenants.data?.data?.filter((t) => t.status === 'PENDING').length ?? 0;

  return (
    <div>
      <PageHeader
        title="Customer Directory"
        description="Every workspace on the platform: its plan, what it is worth, and who looks after it."
        meta={pendingCount > 0 ? <Badge tone="warning">{pendingCount} waiting to be activated</Badge> : null}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setFilters((f) => ({ ...f, q: search || undefined }));
              }}
              className="relative"
            >
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-ink-subtle"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Company, workspace or email"
                aria-label="Search customers"
                className="h-9 w-64 rounded-lg border border-line-strong bg-surface-raised pl-8 pr-3 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-brand-500/40"
              />
            </form>

            <select
              aria-label="Filter by status"
              value={filters.status ?? ''}
              onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value || undefined }))}
              className="h-9 rounded-lg border border-line-strong bg-surface-raised px-2.5 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-500/40"
            >
              <option value="">All statuses</option>
              {TENANT_STATUSES.map((status) => (
                <option key={status.key} value={status.key}>
                  {status.label}
                </option>
              ))}
            </select>

            {/* Phase 48.7: where the workspace came from. */}
            <select
              aria-label="Filter by how they joined"
              value={filters.source ?? ''}
              onChange={(e) => setFilters((f) => ({ ...f, source: e.target.value || undefined }))}
              className="h-9 rounded-lg border border-line-strong bg-surface-raised px-2.5 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-500/40"
            >
              <option value="">Website and contracts</option>
              <option value="self_serve">Signed up on the website</option>
              <option value="contract">From a contract</option>
            </select>
          </div>
        }
      />

      <Card className="overflow-hidden">
        <DataTable
          caption="Customers"
          loading={tenants.isPending}
          error={tenants.isError ? tenants.error : null}
          onRetry={() => tenants.refetch()}
          rows={tenants.data?.data}
          rowKey={(tenant) => tenant.id}
          empty={{
            title: filters.q || filters.status || filters.source ? 'No customers match' : 'No customers yet',
            description:
              filters.q || filters.status
                ? 'Try a different name or status.'
                : 'A customer appears here once a signed lead is converted. Activation is a separate, deliberate step after that.',
          }}
          columns={[
            {
              key: 'name',
              header: 'Customer',
              sortValue: (tenant) => tenant.name.toLowerCase(),
              render: (tenant) => (
                <>
                  <Link
                    to={`/admin/customers/${tenant.id}`}
                    className="font-medium text-link hover:underline"
                  >
                    {tenant.name}
                  </Link>
                  <span className="block text-xs text-ink-subtle">
                    {tenant.slug}
                    {tenant.signupSource === 'self_serve' ? ' · signed up on the website' : ''}
                  </span>
                </>
              ),
            },
            {
              key: 'plan',
              header: 'Plan',
              sortValue: (tenant) => tenant.subscription?.planName ?? null,
              render: (tenant) => (
                <span className="text-ink-muted">{tenant.subscription?.planName ?? '—'}</span>
              ),
            },
            {
              key: 'value',
              header: 'Value',
              align: 'right',
              // Sorted by monthly value, so a yearly deal ranks where it belongs.
              sortValue: (tenant) =>
                tenant.subscription
                  ? tenant.subscription.amountMinor / (tenant.subscription.billingCycle === 'YEARLY' ? 12 : 1)
                  : null,
              render: (tenant) =>
                tenant.subscription
                  ? `${money(tenant.subscription.amountMinor)}/${tenant.subscription.billingCycle === 'YEARLY' ? 'yr' : 'mo'}`
                  : '—',
            },
            {
              key: 'status',
              header: 'Status',
              sortValue: (tenant) => tenant.status,
              render: (tenant) => (
                <>
                  <Badge>{tenant.status}</Badge>
                  {tenant.status === 'SUSPENDED' && tenant.suspendedReason ? (
                    <span className="mt-0.5 block max-w-[14rem] truncate text-xs text-ink-subtle">
                      {tenant.suspendedReason}
                    </span>
                  ) : null}
                </>
              ),
            },
            {
              key: 'owner',
              header: 'Owner',
              render: (tenant) => (
                <span className="block max-w-[14rem] truncate text-ink-muted">
                  {tenant.owner?.email ?? '—'}
                </span>
              ),
            },
            {
              key: 'since',
              header: 'Since',
              sortValue: (tenant) => tenant.activatedAt ?? tenant.createdAt,
              render: (tenant) => (
                <span className="whitespace-nowrap text-ink-muted">
                  {formatDate(tenant.activatedAt ?? tenant.createdAt)}
                </span>
              ),
            },
          ]}
        />
      </Card>

      {tenants.data?.pagination ? (
        <p className="mt-3 text-xs text-ink-subtle">
          {tenants.data.pagination.total} customer
          {tenants.data.pagination.total === 1 ? '' : 's'}
        </p>
      ) : null}
    </div>
  );
}
