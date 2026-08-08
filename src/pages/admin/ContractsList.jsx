import { FileSignature, Search } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { Badge } from '@/components/ui/Badge.jsx';
import { Card } from '@/components/ui/Card.jsx';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import { CONTRACT_STATUSES, useContracts } from '@/lib/api/contracts.js';
import { money } from '@/lib/format.js';

/** Contracts list with filters (module 4.08). */
export function ContractsList() {
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState({});
  const contracts = useContracts(filters);

  return (
    <div className="mx-auto max-w-6xl px-6 py-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-ink">Contracts</h1>
          <p className="mt-0.5 text-sm text-ink-muted">
            A signed contract is what unlocks activating a customer account.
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
              placeholder="Number, company or email"
              aria-label="Search contracts"
              className="h-9 w-60 rounded-lg border border-line-strong bg-surface-raised pl-8 pr-3 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-brand-500/40"
            />
          </form>

          <select
            aria-label="Filter by status"
            value={filters.status ?? ''}
            onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value || undefined }))}
            className="h-9 rounded-lg border border-line-strong bg-surface-raised px-2.5 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-500/40"
          >
            <option value="">All statuses</option>
            {CONTRACT_STATUSES.map((status) => (
              <option key={status.key} value={status.key}>
                {status.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by renewal window"
            onChange={(e) => setFilters((f) => ({ ...f, expiringInDays: e.target.value || undefined }))}
            className="h-9 rounded-lg border border-line-strong bg-surface-raised px-2.5 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-500/40"
          >
            <option value="">Any end date</option>
            <option value="30">Renewing within 30 days</option>
            <option value="90">Renewing within 90 days</option>
          </select>
        </div>
      </header>

      <Card className="mt-6 overflow-hidden">
        {contracts.isPending ? <SkeletonRows rows={5} /> : null}
        {contracts.isError ? (
          <ErrorState error={contracts.error} onRetry={() => contracts.refetch()} />
        ) : null}

        {contracts.data?.data?.length === 0 ? (
          <EmptyState
            icon={FileSignature}
            title="No contracts yet"
            description="Generate one from a lead once you have agreed terms — it is the step that unlocks activation."
          />
        ) : null}

        {contracts.data?.data?.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-line bg-surface-sunken text-left">
                <tr className="text-xs uppercase tracking-wide text-ink-subtle">
                  <th className="px-4 py-2.5 font-medium">Number</th>
                  <th className="px-4 py-2.5 font-medium">Customer</th>
                  <th className="px-4 py-2.5 font-medium">Plan</th>
                  <th className="px-4 py-2.5 text-right font-medium">Value</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium">Ends</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {contracts.data.data.map((contract) => (
                  <tr key={contract.id} className="hover:bg-surface-sunken">
                    <td className="px-4 py-3">
                      <Link
                        to={`/admin/contracts/${contract.id}`}
                        className="font-mono text-xs font-medium text-brand-600 hover:underline"
                      >
                        {contract.number}
                      </Link>
                    </td>
                    <td className="max-w-[16rem] truncate px-4 py-3 text-ink">
                      {contract.lead?.companyName ?? contract.tenant?.name ?? '—'}
                    </td>
                    <td className="px-4 py-3 text-ink-muted">{contract.plan?.name ?? '—'}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-ink">
                      {money(contract.recurringAmountMinor, contract.currency)}
                      <span className="text-ink-subtle">
                        /{contract.billingCycle === 'YEARLY' ? 'yr' : 'mo'}
                      </span>
                      {contract.isCustomPricing ? (
                        <Badge tone="warning" className="ml-2">
                          Custom
                        </Badge>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <Badge>{contract.status}</Badge>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-ink-muted">
                      {contract.endsAt ? new Date(contract.endsAt).toLocaleDateString() : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </Card>

      {contracts.data?.pagination ? (
        <p className="mt-3 text-xs text-ink-subtle">
          {contracts.data.pagination.total} contract
          {contracts.data.pagination.total === 1 ? '' : 's'}
        </p>
      ) : null}
    </div>
  );
}
