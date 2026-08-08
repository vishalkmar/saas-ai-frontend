import { useState } from 'react';
import { Info, TrendingDown, TrendingUp } from 'lucide-react';

import { BarBreakdown, LineChart } from '@/components/charts/Chart.jsx';
import { Card, CardBody, CardHeader, StatTile } from '@/components/ui/Card.jsx';
import { ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import { useRevenueDashboard } from '@/lib/api/billing.js';
import { formatEnum, money } from '@/lib/format.js';

/**
 * The Revenue Dashboard (module 9.07).
 *
 * Every metric here is defined in the API repo's `docs/metrics.md`, and the
 * screen quotes those definitions in the small print rather than leaving the
 * reader to guess. A dashboard whose numbers cannot be explained gets argued
 * with instead of used.
 *
 * The charts are hand-drawn SVG — see `components/charts/Chart.jsx` for why the
 * bundle does not carry a charting library for three shapes.
 */
export function RevenueDashboard() {
  const [months, setMonths] = useState(12);
  const [churnDays, setChurnDays] = useState(30);

  const { data, isPending, error, refetch } = useRevenueDashboard({ months, churnDays });

  if (isPending) return <SkeletonRows rows={8} />;
  if (error) return <ErrorState error={error} onRetry={refetch} />;

  const { recurring, trend, churn, planMix, cohorts, margin, collections } = data;

  const latest = trend.series.at(-1);
  const growing = (latest?.growthPct ?? 0) >= 0;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Revenue Dashboard</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Recurring revenue, churn and where it is coming from.
          </p>
        </div>

        <div className="flex gap-2">
          <label className="text-sm">
            <span className="sr-only">Trend window</span>
            <select
              value={months}
              onChange={(e) => setMonths(Number(e.target.value))}
              className="rounded-lg border border-slate-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              {[6, 12, 24].map((m) => (
                <option key={m} value={m}>
                  Last {m} months
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="sr-only">Churn window</span>
            <select
              value={churnDays}
              onChange={(e) => setChurnDays(Number(e.target.value))}
              className="rounded-lg border border-slate-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              {[30, 60, 90].map((d) => (
                <option key={d} value={d}>
                  {d}-day churn
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label="MRR"
          value={money(recurring.mrrMinor)}
          hint={
            latest?.growthPct == null
              ? 'Monthly recurring revenue'
              : `${growing ? '+' : ''}${latest.growthPct}% vs last month`
          }
          tone={growing ? 'success' : 'danger'}
        />
        <StatTile label="ARR" value={money(recurring.arrMinor)} hint="MRR × 12" />
        <StatTile
          label="Paying customers"
          value={String(recurring.payingCustomers)}
          hint={`${money(recurring.arpaMinor)} average`}
        />
        <StatTile
          label={`Revenue churn (${churn.windowDays}d)`}
          value={`${churn.revenueChurnPct}%`}
          hint={`${churn.customerChurnPct}% of customers`}
          tone={churn.revenueChurnPct > 5 ? 'danger' : 'default'}
        />
      </div>

      {/*
        Trials sit outside the headline numbers on purpose: they have paid
        nothing, and folding them into MRR describes a month that has not
        happened. Showing them separately answers "what if they all convert"
        without letting that number leak into the one people quote.
      */}
      {recurring.trials.count > 0 ? (
        <p className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
          <Info className="mt-0.5 size-4 shrink-0 text-slate-400" aria-hidden />
          <span>
            <strong>{recurring.trials.count}</strong> workspace
            {recurring.trials.count === 1 ? '' : 's'} on trial, worth{' '}
            <strong>{money(recurring.trials.pipelineMrrMinor)}</strong> per month if every one converts. Not
            counted in MRR above.
          </span>
        </p>
      ) : null}

      <Card>
        <CardHeader
          title="Recurring revenue"
          description={`Invoiced recurring revenue, normalised to a month. Last ${months} months.`}
          action={
            <span
              className={`flex items-center gap-1 text-sm font-medium ${growing ? 'text-emerald-600' : 'text-red-600'}`}
            >
              {growing ? (
                <TrendingUp className="size-4" aria-hidden />
              ) : (
                <TrendingDown className="size-4" aria-hidden />
              )}
              {latest?.growthPct == null ? '—' : `${latest.growthPct}%`}
            </span>
          }
        />
        <CardBody>
          <LineChart
            points={trend.series.map((m) => ({ label: m.month, value: m.recurringMinor }))}
            formatValue={(v) => money(v)}
            ariaLabel={`Recurring revenue over the last ${months} months, ending at ${money(latest?.recurringMinor ?? 0)}`}
            height={200}
          />

          {/* The numbers behind the chart. A chart alone is unreadable to a
              screen reader and un-checkable by anyone who wants the figure. */}
          <details className="mt-4">
            <summary className="cursor-pointer text-sm text-slate-500 hover:text-slate-700">
              Show the numbers
            </summary>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th scope="col" className="py-2 font-medium">
                      Month
                    </th>
                    <th scope="col" className="py-2 text-right font-medium">
                      Recurring
                    </th>
                    <th scope="col" className="py-2 text-right font-medium">
                      Overage
                    </th>
                    <th scope="col" className="py-2 text-right font-medium">
                      One-off
                    </th>
                    <th scope="col" className="py-2 text-right font-medium">
                      Invoiced
                    </th>
                    <th scope="col" className="py-2 text-right font-medium">
                      Collected
                    </th>
                    <th scope="col" className="py-2 text-right font-medium">
                      Growth
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {trend.series.map((m) => (
                    <tr key={m.month}>
                      <td className="py-2 text-slate-600 dark:text-slate-300">{m.month}</td>
                      <td className="py-2 text-right tabular-nums">{money(m.recurringMinor)}</td>
                      <td className="py-2 text-right tabular-nums text-slate-500">{money(m.overageMinor)}</td>
                      <td className="py-2 text-right tabular-nums text-slate-500">{money(m.oneOffMinor)}</td>
                      <td className="py-2 text-right tabular-nums">{money(m.invoicedMinor)}</td>
                      <td className="py-2 text-right tabular-nums">{money(m.collectedMinor)}</td>
                      <td className="py-2 text-right tabular-nums text-slate-500">
                        {m.growthPct == null ? '—' : `${m.growthPct}%`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </CardBody>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Plan mix" description="Where the recurring revenue actually comes from." />
          <CardBody>
            <BarBreakdown
              items={planMix.plans.map((p) => ({
                label: p.planName,
                value: p.mrrMinor,
                hint: `${p.customers} customer${p.customers === 1 ? '' : 's'} · ${p.mrrSharePct}%`,
              }))}
              formatValue={(v) => money(v)}
              ariaLabel="Monthly recurring revenue by plan"
            />
            <p className="mt-4 text-xs text-slate-400">
              Customers and revenue rarely rank the same way — the cheapest plan usually has the most
              customers and the least revenue.
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Outstanding"
            description={`${money(collections.outstandingMinor)} across ${collections.invoiceCount} invoices.`}
          />
          <CardBody>
            <BarBreakdown
              items={Object.values(collections.ageing).map((b) => ({
                label: b.label,
                value: b.minor,
                hint: `${b.count} invoice${b.count === 1 ? '' : 's'}`,
              }))}
              formatValue={(v) => money(v)}
              ariaLabel="Outstanding invoices by how overdue they are"
            />
            <p className="mt-4 text-xs text-slate-400">
              {collections.customersOwing} customer
              {collections.customersOwing === 1 ? '' : 's'} owing.
            </p>
          </CardBody>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title={`Churn — last ${churn.windowDays} days`}
            description="Measured against the customer base at the start of the window."
          />
          <CardBody className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <StatTile
                label="Customer churn"
                value={`${churn.customerChurnPct}%`}
                hint={`${churn.churned.customers} of ${churn.base.customers}`}
              />
              <StatTile
                label="Revenue churn"
                value={`${churn.revenueChurnPct}%`}
                hint={`${money(churn.churned.mrrMinor)} of ${money(churn.base.mrrMinor)}`}
              />
            </div>

            {Object.keys(churn.reasons).length > 0 ? (
              <BarBreakdown
                items={Object.entries(churn.reasons).map(([reason, count]) => ({
                  label: formatEnum(reason),
                  value: count,
                }))}
                formatValue={(v) => String(v)}
                ariaLabel="Reasons customers gave for cancelling"
              />
            ) : (
              <p className="text-sm text-slate-400">Nobody cancelled in this window.</p>
            )}

            {churn.medianLifetimeDays != null ? (
              <p className="text-xs text-slate-400">
                Median lifetime of a churned customer: {churn.medianLifetimeDays} days.
              </p>
            ) : null}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Cohorts" description="What each signup month is worth now." />
          <CardBody className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th scope="col" className="py-2 font-medium">
                    Cohort
                  </th>
                  <th scope="col" className="py-2 text-right font-medium">
                    Joined
                  </th>
                  <th scope="col" className="py-2 text-right font-medium">
                    Retained
                  </th>
                  <th scope="col" className="py-2 text-right font-medium">
                    Now worth
                  </th>
                  <th scope="col" className="py-2 text-right font-medium">
                    NRR
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {cohorts.cohorts
                  .filter((c) => c.joined > 0)
                  .map((c) => (
                    <tr key={c.cohort}>
                      <td className="py-2 text-slate-600 dark:text-slate-300">{c.cohort}</td>
                      <td className="py-2 text-right tabular-nums">{c.joined}</td>
                      <td className="py-2 text-right tabular-nums">
                        {c.retained}
                        <span className="ml-1 text-xs text-slate-400">
                          {c.retentionPct == null ? '' : `${c.retentionPct}%`}
                        </span>
                      </td>
                      <td className="py-2 text-right tabular-nums">{money(c.currentMrrMinor)}</td>
                      <td
                        className={`py-2 text-right tabular-nums ${
                          (c.netRevenueRetentionPct ?? 0) >= 100 ? 'text-emerald-600' : 'text-slate-500'
                        }`}
                      >
                        {c.netRevenueRetentionPct == null ? '—' : `${c.netRevenueRetentionPct}%`}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
            {cohorts.cohorts.every((c) => c.joined === 0) ? (
              <p className="py-6 text-center text-sm text-slate-400">No signups in this window yet.</p>
            ) : (
              <p className="mt-3 text-xs text-slate-400">
                NRR above 100% means the cohort is worth more now than at signup — expansion outpacing churn.
              </p>
            )}
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title="Margin" description="Revenue against the cost of serving it." />
        <CardBody>
          {margin.costDataAvailable ? (
            <LineChart
              points={margin.series.map((m) => ({ label: m.month, value: m.grossMarginMinor }))}
              formatValue={(v) => money(v)}
              ariaLabel="Gross margin by month"
              height={160}
            />
          ) : (
            /*
              Deliberately not a chart of 100%. A margin of 100% and "we are not
              measuring cost yet" look identical in a number and are completely
              different facts — so this says which one it is.
            */
            <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-100">
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>{margin.note}</span>
            </p>
          )}
        </CardBody>
      </Card>

      <p className="text-xs text-slate-400">
        Definitions for every metric on this screen are in <code>docs/metrics.md</code> in the API repository.
        Recurring revenue is what customers are contracted to pay, not cash collected — the two are supposed
        to differ.
      </p>
    </div>
  );
}
