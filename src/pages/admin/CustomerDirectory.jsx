import { Building2, Search } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { Badge } from '@/components/ui/Badge.jsx';
import { Card } from '@/components/ui/Card.jsx';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import { TENANT_STATUSES, useTenants } from '@/lib/api/tenants.js';
import { formatDate, money } from '@/lib/format.js';

/** The customer directory (spec §2, Admin Portal). */
export function CustomerDirectory() {
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState({});
  const tenants = useTenants(filters);

  const pendingCount = tenants.data?.data?.filter((t) => t.status === 'PENDING').length ?? 0;

  return (
    <div className="mx-auto max-w-6xl px-6 py-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-ink">Customers</h1>
          <p className="mt-0.5 text-sm text-ink-muted">
            {pendingCount > 0
              ? `${pendingCount} workspace${pendingCount === 1 ? '' : 's'} waiting to be activated.`
              : 'Every workspace on the platform.'}
          </p>
        </div>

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
        </div>
      </header>

      <Card className="mt-6 overflow-hidden">
        {tenants.isPending ? <SkeletonRows rows={5} /> : null}
        {tenants.isError ? <ErrorState error={tenants.error} onRetry={() => tenants.refetch()} /> : null}

        {tenants.data?.data?.length === 0 ? (
          <EmptyState
            icon={Building2}
            title="No customers yet"
            description="A customer appears here once a signed lead is converted. Activation is a separate, deliberate step after that."
          />
        ) : null}

        {tenants.data?.data?.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-line bg-surface-sunken text-left">
                <tr className="text-xs uppercase tracking-wide text-ink-subtle">
                  <th className="px-4 py-2.5 font-medium">Customer</th>
                  <th className="px-4 py-2.5 font-medium">Plan</th>
                  <th className="px-4 py-2.5 text-right font-medium">Value</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium">Owner</th>
                  <th className="px-4 py-2.5 font-medium">Since</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {tenants.data.data.map((tenant) => (
                  <tr key={tenant.id} className="hover:bg-surface-sunken">
                    <td className="px-4 py-3">
                      <Link
                        to={`/admin/customers/${tenant.id}`}
                        className="font-medium text-brand-600 hover:underline"
                      >
                        {tenant.name}
                      </Link>
                      <span className="block text-xs text-ink-subtle">{tenant.slug}</span>
                    </td>
                    <td className="px-4 py-3 text-ink-muted">{tenant.subscription?.planName ?? '—'}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-ink">
                      {tenant.subscription
                        ? `${money(tenant.subscription.amountMinor)}/${
                            tenant.subscription.billingCycle === 'YEARLY' ? 'yr' : 'mo'
                          }`
                        : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <Badge>{tenant.status}</Badge>
                      {tenant.status === 'SUSPENDED' && tenant.suspendedReason ? (
                        <span className="mt-0.5 block max-w-[14rem] truncate text-xs text-ink-subtle">
                          {tenant.suspendedReason}
                        </span>
                      ) : null}
                    </td>
                    <td className="max-w-[14rem] truncate px-4 py-3 text-ink-muted">
                      {tenant.owner?.email ?? '—'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-ink-muted">
                      {formatDate(tenant.activatedAt ?? tenant.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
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
