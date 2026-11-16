import { Gauge } from 'lucide-react';

import { LineChart } from '@/components/charts/Chart.jsx';
import { Card, CardBody, CardHeader } from '@/components/ui/Card.jsx';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/states.jsx';
import { useMyUsage } from '@/lib/api/usage.js';
import { formatDate, money } from '@/lib/format.js';
import { Badge } from '@/components/ui/Badge.jsx';
import { PageHeader } from '@/components/ui/PageHeader.jsx';

/**
 * Usage & Billing (module 29.06).
 *
 * What the plan includes, how much of it is used, and what happens at the
 * limit — said next to each bar, because "billed", "blocked" and "warned" are
 * three very different things to discover the hard way.
 *
 * Never the platform's own cost: that is not the customer's business, and the
 * API this reads does not carry it.
 */

const AT_LIMIT = {
  billed: 'Going over is billed at your plan’s overage rate.',
  blocked: 'At the limit this stops until the next period.',
  warned: 'You are warned at the limit; nothing is stopped.',
};

const UNITS = { MESSAGES: '', CALL_MINUTES: ' min', REPORTS_GENERATED: '', STORAGE_MB: ' MB' };

const PERIOD_LABEL = { billing: 'this billing period', calendar: 'this calendar month', level: 'stored now' };

export function UsagePage() {
  const { data, isLoading, isError, error, refetch } = useMyUsage();

  if (isLoading) return <LoadingState label="Loading usage…" />;
  if (isError) return <ErrorState error={error} onRetry={refetch} />;

  if (!data?.plan) {
    return (
      <div className="space-y-6">
        <Header />
        <EmptyState
          icon={Gauge}
          title="No active plan"
          description="Usage is measured against a plan. Once your workspace has one, it appears here."
        />
      </div>
    );
  }

  const messages = data.series.find((s) => s.metric === 'MESSAGES')?.points ?? [];

  return (
    <div className="space-y-6">
      <Header plan={data.plan} period={data.period} />

      <div className="grid gap-4 md:grid-cols-2">
        {data.meters.map((meter) => (
          <Meter key={meter.metric} meter={meter} />
        ))}
      </div>

      <Card role="region" aria-label="Overage so far">
        <CardHeader
          title="Overage so far"
          description="An estimate for this period. The final figure is invoiced after the period closes."
        />
        <CardBody>
          {data.overage.totalMinor > 0 ? (
            <div className="space-y-2">
              {data.overage.lines.map((line) => (
                <p key={line.metric} className="flex justify-between text-sm text-ink">
                  <span>
                    {line.excess.toLocaleString('en-IN')} {line.label} over the plan
                  </span>
                  <span className="tabular-nums">
                    {money(line.amountMinor, data.plan.currency, { precise: true })}
                  </span>
                </p>
              ))}
              <p className="flex justify-between border-t border-line pt-2 text-sm font-semibold text-ink">
                <span>Total</span>
                <span className="tabular-nums">
                  {money(data.overage.totalMinor, data.plan.currency, { precise: true })}
                </span>
              </p>
            </div>
          ) : (
            <p className="text-sm text-ink-muted">Nothing over your plan this period.</p>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Messages per day" description="Last 30 days, updated hourly." />
        <CardBody>
          <LineChart
            points={messages.map((p) => ({ label: p.day, value: p.value }))}
            formatValue={(v) => v.toLocaleString('en-IN')}
            ariaLabel={`Messages per day over the last 30 days, ${messages.reduce((t, p) => t + p.value, 0)} in total`}
          />
        </CardBody>
      </Card>
    </div>
  );
}

function Header({ plan, period }) {
  return (
    <PageHeader
      className="mb-0"
      title="Usage & Billing"
      description="What your plan includes, how much of this period you have used, and what any overage will cost."
      meta={
        plan ? (
          <Badge tone="neutral">
            {plan.name} · {formatDate(period.start)} – {formatDate(period.end)}
          </Badge>
        ) : null
      }
    />
  );
}

function Meter({ meter }) {
  const unit = UNITS[meter.metric] ?? '';
  const pct = meter.percentUsed ?? 0;
  const over = !meter.unlimited && meter.used >= meter.included;
  const near = !over && pct >= 80;

  let barColour = 'bg-brand-500';
  if (over) barColour = 'bg-danger';
  else if (near) barColour = 'bg-warning';

  return (
    <Card role="region" aria-label={meter.label}>
      <CardBody className="space-y-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-sm font-medium capitalize text-ink">{meter.label}</h2>
          <span className="text-xs text-ink-subtle">{PERIOD_LABEL[meter.period]}</span>
        </div>

        <p className="text-2xl font-semibold tabular-nums text-ink">
          {meter.used.toLocaleString('en-IN')}
          {unit}
          <span className="ml-1 text-sm font-normal text-ink-muted">
            {meter.unlimited ? '· unlimited' : `of ${meter.included.toLocaleString('en-IN')}${unit}`}
          </span>
        </p>

        {meter.unlimited ? null : (
          <div
            className="h-2 overflow-hidden rounded-full bg-surface-sunken"
            role="progressbar"
            aria-label={`${meter.label} used`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.min(pct, 100)}
          >
            <div className={`h-full rounded-full ${barColour}`} style={{ width: `${Math.min(pct, 100)}%` }} />
          </div>
        )}

        {meter.atLimit ? (
          <p className={`text-xs ${over ? 'text-danger' : 'text-ink-muted'}`}>
            {over ? 'Limit reached. ' : ''}
            {AT_LIMIT[meter.atLimit]}
          </p>
        ) : null}
      </CardBody>
    </Card>
  );
}
