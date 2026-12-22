import { useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';

import { BarBreakdown, LineChart } from '@/components/charts/Chart.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader, StatTile } from '@/components/ui/Card.jsx';
import { ErrorState, LoadingState } from '@/components/ui/states.jsx';
import { usePlatformUsage, useTenantCost } from '@/lib/api/usage.js';
import { formatDateTime, formatEnum, money } from '@/lib/format.js';

/**
 * Platform Usage & AI Cost Monitor (module 29.05).
 *
 * The question this screen answers is "which customers cost us more than they
 * pay?", so the table is sorted lowest margin first and anything under the
 * alert threshold is marked.
 *
 * Margin is **projected**: cost so far, run forward to the end of the month at
 * the same daily rate, against this month's revenue. A month-to-date margin
 * flatters every customer until the last day, because the fee is earned on day
 * one and the cost arrives through the month. The header says which it is.
 */

const pct = (value) => (value === null || value === undefined ? '—' : `${value}%`);

export function UsageCostMonitor() {
  const { data, isLoading, isError, error, refetch } = usePlatformUsage();
  const [selected, setSelected] = useState(null);

  if (isLoading) return <LoadingState label="Loading usage and cost…" />;
  if (isError) return <ErrorState error={error} onRetry={refetch} />;

  const { totals } = data;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold text-ink">Usage &amp; AI Cost</h1>
        <p className="mt-1 text-sm text-ink-muted">
          {data.month} · day {data.elapsedDays} of {data.daysInMonth}. Margin is projected to month end at the
          cost rate so far.
          {data.lastRollupAt
            ? ` Costs as of ${formatDateTime(data.lastRollupAt)}.`
            : ' No rollup has run yet.'}
        </p>
      </header>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatTile
          label="Revenue this month"
          value={money(totals.revenueMinor)}
          hint="Subscriptions + overage accrued"
        />
        <StatTile
          label="AI cost so far"
          value={money(totals.costMinor)}
          hint={`Projected ${money(totals.projectedCostMinor)}`}
        />
        <StatTile
          label="Projected margin"
          value={pct(totals.marginPct)}
          tone={totals.marginPct !== null && totals.marginPct < data.thresholdPct ? 'negative' : 'default'}
          hint={`Alert below ${data.thresholdPct}%`}
        />
        <StatTile
          label="Below threshold"
          value={String(totals.tenantsBelowThreshold)}
          tone={totals.tenantsBelowThreshold > 0 ? 'negative' : 'default'}
          hint="Customers"
        />
      </div>

      <Card>
        <CardHeader title="Cost per day" description={`Last ${data.series.length} days, all customers.`} />
        <CardBody>
          <LineChart
            points={data.series.map((p) => ({ label: p.day, value: p.costMinor }))}
            formatValue={(v) => money(v, 'INR', { precise: true })}
            ariaLabel={`AI cost per day over the last ${data.series.length} days`}
          />
        </CardBody>
      </Card>

      <Card role="region" aria-label="Customers by margin">
        <CardHeader title="Customers" description="Lowest projected margin first." />
        <CardBody className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">Revenue, cost and margin for each customer this month</caption>
              <thead className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-subtle">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Customer
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    Revenue
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    Cost so far
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    Projected cost
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    Margin
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    Messages
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    Tokens
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    Call min
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.tenants.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-ink-muted">
                      No customers with a plan or usage this month.
                    </td>
                  </tr>
                ) : (
                  data.tenants.map((tenant) => (
                    <tr key={tenant.tenantId} className="hover:bg-surface-sunken">
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          className="text-left font-medium text-ink hover:underline"
                          onClick={() => setSelected(tenant)}
                        >
                          {tenant.name}
                        </button>
                        <span className="block text-xs text-ink-subtle">
                          {tenant.planName ?? 'No plan'}
                          {tenant.status ? ` · ${formatEnum(tenant.status)}` : ''}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">{money(tenant.revenueMinor)}</td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {money(tenant.costMinor, 'INR', { precise: true })}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {money(tenant.projectedCostMinor)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        <MarginCell tenant={tenant} />
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {tenant.usage.messages.toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {tenant.usage.tokens.toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {tenant.usage.callMinutes.toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardBody>
      </Card>

      {selected ? <TenantDetail tenant={selected} onClose={() => setSelected(null)} /> : null}
    </div>
  );
}

function MarginCell({ tenant }) {
  if (tenant.belowThreshold) {
    return (
      <span className="inline-flex items-center gap-1 font-medium text-danger">
        <AlertTriangle className="size-3.5" aria-label="Below the alert threshold" />
        {pct(tenant.marginPct)}
      </span>
    );
  }
  if (tenant.marginPct === null) {
    return (
      <span className="text-ink-subtle" title="No revenue this month — a trial or lapsed account">
        no revenue
      </span>
    );
  }
  return pct(tenant.marginPct);
}

function TenantDetail({ tenant, onClose }) {
  const { data, isLoading, isError, error, refetch } = useTenantCost(tenant.tenantId);

  return (
    <Card role="region" aria-label={`Cost detail for ${tenant.name}`}>
      <CardHeader
        title={tenant.name}
        description="This month’s cost by what was used and by model."
        action={
          <Button variant="ghost" size="sm" onClick={onClose} aria-label="Close detail">
            <X className="size-4" aria-hidden />
          </Button>
        }
      />
      <CardBody>
        {isLoading ? <LoadingState label="Loading…" /> : null}
        {isError ? <ErrorState error={error} onRetry={refetch} /> : null}
        {data ? (
          <div className="grid gap-6 lg:grid-cols-2">
            <div>
              <h3 className="mb-3 text-sm font-medium text-ink">By metric</h3>
              <BarBreakdown
                items={data.byMetric.map((m) => ({
                  label: formatEnum(m.metric),
                  value: m.costMinor,
                  hint: m.quantity.toLocaleString('en-IN'),
                }))}
                formatValue={(v) => money(v, 'INR', { precise: true })}
                ariaLabel={`Cost by metric for ${tenant.name}`}
              />
            </div>
            <div>
              <h3 className="mb-3 text-sm font-medium text-ink">By model</h3>
              {data.byModel.length === 0 ? (
                <p className="text-sm text-ink-muted">No model calls this month.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead className="text-left text-xs uppercase text-ink-subtle">
                    <tr>
                      <th scope="col" className="py-1 font-medium">
                        Model
                      </th>
                      <th scope="col" className="py-1 text-right font-medium">
                        Tokens
                      </th>
                      <th scope="col" className="py-1 text-right font-medium">
                        Cost
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.byModel.map((m) => (
                      <tr key={m.model}>
                        <td className="truncate py-1 text-ink">{m.model}</td>
                        <td className="py-1 text-right tabular-nums">
                          {(m.tokensIn + m.tokensOut + m.embeddingTokens).toLocaleString('en-IN')}
                        </td>
                        <td className="py-1 text-right tabular-nums">
                          {money(m.costMinor, 'INR', { precise: true })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
            <div className="lg:col-span-2">
              <LineChart
                points={data.series.map((p) => ({ label: p.day, value: p.costMinor }))}
                formatValue={(v) => money(v, 'INR', { precise: true })}
                ariaLabel={`Daily cost for ${tenant.name}`}
                height={140}
              />
            </div>
          </div>
        ) : null}
      </CardBody>
    </Card>
  );
}
