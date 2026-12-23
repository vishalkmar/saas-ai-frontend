import { Link } from 'react-router-dom';

import { LineChart } from '@/components/charts/Chart.jsx';
import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '@/components/ui/Card.jsx';
import { PageHeader } from '@/components/ui/PageHeader.jsx';
import { ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import { CATEGORY_LABELS, ChartCard, MeterList, SegmentedBar, StatTile, formatUsed } from '@/components/usage/UsageBits.jsx';
import { useUsageOverview } from '@/lib/api/usage.js';
import { formatDate, money } from '@/lib/format.js';
import { formatCount } from '@/lib/format-usage.js';

/**
 * Usage & Billing — Overview (Phase 48.9): the plan, the headline numbers,
 * what is close to a limit, storage at a glance and this month's messages.
 */
export function UsageOverviewPage() {
  const overview = useUsageOverview();

  if (overview.isPending) return <SkeletonRows rows={8} />;
  if (overview.isError) return <ErrorState error={overview.error} onRetry={() => overview.refetch()} />;

  const { plan, subscription, fallback, period, kpis, estimate, closeToLimit, storage, trend } = overview.data;
  const range = `${formatDate(period.start)} – ${formatDate(new Date(new Date(period.end).getTime() - 1))}`;
  const thisMonth = trend.current.reduce((sum, point) => sum + point.value, 0);
  const lastMonthSoFar = trend.previous.slice(0, trend.current.length).reduce((sum, point) => sum + point.value, 0);
  const change = lastMonthSoFar ? Math.round(((thisMonth - lastMonthSoFar) / lastMonthSoFar) * 100) : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Usage & Billing"
        description="Your plan, what you have used this month, and what it will cost."
        meta={
          <Link to="/app/usage/plan" className="no-underline">
            <Badge tone="neutral">
              {plan?.name ?? 'Free'} · {range}
            </Badge>
          </Link>
        }
        actions={<Button to="/app/usage/plans">Change plan</Button>}
      />

      <Card>
        <CardBody className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wide text-ink-subtle">Your plan</p>
            <p className="mt-1 text-xl font-semibold text-ink">{plan?.name ?? 'Free'}</p>
            <p className="mt-0.5 text-sm text-ink-muted">
              {fallback
                ? 'Your workspace has no paid subscription, so the Free limits apply.'
                : subscription?.cancelAtPeriodEnd
                  ? `Ends on ${formatDate(subscription.renewsAt)}.`
                  : subscription?.renewsAt
                    ? `${subscription.amountMinor ? `${money(subscription.amountMinor, subscription.currency)} / ${subscription.billingCycle === 'YEARLY' ? 'year' : 'month'} · ` : ''}renews ${formatDate(subscription.renewsAt)}`
                    : null}
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" to="/app/usage/plan">
              See every limit
            </Button>
          </div>
        </CardBody>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {kpis.filter(Boolean).map((limit) => (
          <StatTile
            key={limit.key}
            label={limit.label}
            value={formatUsed(limit.used, limit.unit)}
            hint={limit.unlimited ? 'Unlimited' : `of ${formatUsed(limit.value, limit.unit)}${limit.kind === 'period' ? ' this month' : ''}`}
          />
        ))}
        <StatTile
          label="Estimated this month"
          value={money(estimate.totalMinor, estimate.currency)}
          hint={[
            estimate.addOnsMinor ? `${money(estimate.addOnsMinor, estimate.currency)} add-ons` : null,
            estimate.overageMinor ? `includes ${money(estimate.overageMinor, estimate.currency)} over plan` : 'no charges over your plan',
          ]
            .filter(Boolean)
            .join(' · ')}
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Closest to a limit" description="The three limits with the most used." action={<Link className="text-sm text-link hover:underline" to="/app/usage/plan">All limits</Link>} />
          <CardBody>
            {closeToLimit.length ? (
              <MeterList limits={closeToLimit} />
            ) : (
              <p className="text-sm text-ink-muted">Nothing used yet this month.</p>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Storage"
            description={
              storage.limit?.unlimited
                ? `${formatUsed(storage.totalBytes, 'bytes')} stored, no limit`
                : `${formatUsed(storage.totalBytes, 'bytes')} of ${formatUsed(storage.limit?.value, 'bytes')}`
            }
          />
          <CardBody>
            {storage.totalBytes ? (
              <SegmentedBar
                label="Storage by category"
                total={storage.totalBytes}
                parts={storage.byCategory.map((row) => ({ key: row.category, label: CATEGORY_LABELS[row.category] ?? row.category, value: row.bytes }))}
              />
            ) : (
              <p className="text-sm text-ink-muted">Nothing stored yet. Add a document or a website in the Training Studio.</p>
            )}
          </CardBody>
        </Card>
      </div>

      <ChartCard
        title="Messages per day"
        description={
          change === null
            ? `${formatCount(thisMonth)} this month so far.`
            : `${formatCount(thisMonth)} this month so far, ${change >= 0 ? `${change}% more` : `${Math.abs(change)}% fewer`} than by this day last month. Updated every 15 minutes.`
        }
        chart={
          <LineChart
            points={trend.current.map((point) => ({ label: point.day.slice(5), value: point.value }))}
            formatValue={(value) => formatCount(value)}
            ariaLabel={`Messages per day this month, ${formatCount(thisMonth)} in total`}
          />
        }
        table={
          <div className="max-h-72 overflow-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-subtle">
                  <th className="py-2 pr-4 font-medium">Day</th>
                  <th className="py-2 pr-4 text-right font-medium">This month</th>
                  <th className="py-2 text-right font-medium">Same day last month</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {trend.current.map((point, index) => (
                  <tr key={point.day}>
                    <td className="py-1.5 pr-4 text-ink">{formatDate(point.day)}</td>
                    <td className="py-1.5 pr-4 text-right tabular-nums text-ink">{formatCount(point.value)}</td>
                    <td className="py-1.5 text-right tabular-nums text-ink-muted">{formatCount(trend.previous[index]?.value ?? 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        }
      />

      {estimate.lines.length ? (
        <Card>
          <CardHeader title="Over your plan so far" description="An estimate; the final figure is invoiced after the month closes." />
          <CardBody>
            <ul className="divide-y divide-line text-sm">
              {estimate.lines.map((line) => (
                <li key={line.key} className="flex justify-between gap-4 py-2">
                  <span className="text-ink">
                    {line.label}: {formatCount(line.excess)} over
                  </span>
                  <span className="tabular-nums text-ink">{money(line.amountMinor, estimate.currency)}</span>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      ) : null}
    </div>
  );
}
