import { Download, Save, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import { StackedColumns } from '@/components/charts/UsageCharts.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '@/components/ui/Card.jsx';
import { PageHeader } from '@/components/ui/PageHeader.jsx';
import { Select } from '@/components/ui/Select.jsx';
import { useToast } from '@/components/ui/feedback.jsx';
import { ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import { ChartCard } from '@/components/usage/UsageBits.jsx';
import { downloadFile } from '@/lib/api/billing.js';
import { useUsageExplorer } from '@/lib/api/usage.js';
import { money } from '@/lib/format.js';
import { formatCount } from '@/lib/format-usage.js';

/**
 * Usage explorer (Phase 48.11): any metric, grouped by agent, feature,
 * channel, person or API key, over any range — with the table, the change
 * against the range before, a CSV, and views saved in this browser. The view
 * lives in the address, so a link reproduces it.
 */
const RANGES = [
  { value: '1', label: 'Last 24 hours' },
  { value: '7', label: 'Last 7 days' },
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
  { value: '365', label: 'Last 12 months' },
];
const GROUPINGS = [
  { value: 'none', label: 'No grouping' },
  { value: 'agent', label: 'Agent' },
  { value: 'feature', label: 'Feature' },
  { value: 'channel', label: 'Channel' },
  { value: 'person', label: 'Person or key' },
  { value: 'api_key', label: 'API key' },
];
const VIEWS_KEY = 'usage-explorer-views';

function savedViews() {
  try {
    return JSON.parse(window.localStorage.getItem(VIEWS_KEY) ?? '[]');
  } catch {
    return [];
  }
}

function bucketLabel(bucket, granularity) {
  const date = new Date(`${bucket}:00Z`);
  if (granularity === 'hour')
    {return date.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', timeZone: 'UTC' });}
  if (granularity === 'month')
    {return date.toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' });}
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

export function ExplorerPage() {
  const [params, setParams] = useSearchParams();
  const toast = useToast();
  const [views, setViews] = useState(savedViews);
  const metric = params.get('metric') ?? 'MESSAGES';
  const groupBy = params.get('groupBy') ?? 'none';
  // A fixed window (from an invoice link) wins over the relative range.
  const fixedFrom = params.get('from');
  const fixedTo = params.get('to');
  const fixed =
    fixedFrom && fixedTo && !Number.isNaN(Date.parse(fixedFrom)) && !Number.isNaN(Date.parse(fixedTo))
      ? { from: fixedFrom, to: fixedTo }
      : null;
  const range = fixed ? 'fixed' : (params.get('range') ?? '30');

  // Whole minutes, so the query key (and the cache) does not change every render.
  const query = useMemo(() => {
    if (fixed)
      {return {
        metric,
        groupBy,
        from: new Date(fixed.from).toISOString(),
        to: new Date(fixed.to).toISOString(),
      };}
    const to = new Date(Math.ceil(Date.now() / 60_000) * 60_000);
    const from = new Date(to.getTime() - Number(range) * 86_400_000);
    return { metric, groupBy, from: from.toISOString(), to: to.toISOString() };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [metric, groupBy, range, fixed?.from, fixed?.to]);
  const explorer = useUsageExplorer(query);

  const set = (patch) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      for (const [key, value] of Object.entries(patch)) next.set(key, value);
      if ('range' in patch) {
        next.delete('from');
        next.delete('to');
      }
      return next;
    });

  function saveView() {
    const name = window.prompt('Name this view');
    if (!name?.trim()) return;
    const next = [
      ...views.filter((view) => view.name !== name.trim()),
      { name: name.trim(), metric, groupBy, range, ...(fixed ?? {}) },
    ].slice(-10);
    window.localStorage.setItem(VIEWS_KEY, JSON.stringify(next));
    setViews(next);
    toast.success(`Saved “${name.trim()}”.`);
  }

  function forgetView(name) {
    const next = views.filter((view) => view.name !== name);
    window.localStorage.setItem(VIEWS_KEY, JSON.stringify(next));
    setViews(next);
  }

  async function exportCsv() {
    try {
      await downloadFile('/tenant/usage/explore.csv', `usage-${metric.toLowerCase()}-${groupBy}.csv`, query);
    } catch (error) {
      toast.error(error.message, { error });
    }
  }

  const data = explorer.data;
  const meters = data?.meters ?? [{ key: 'MESSAGES', label: 'Messages' }];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Usage explorer"
        description="Any metric, split the way you need it. Updated every 15 minutes; grouping by channel, person or key covers up to 90 days."
        actions={
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={saveView}>
              <Save className="size-4" aria-hidden="true" />
              Save view
            </Button>
            <Button variant="secondary" size="sm" onClick={exportCsv} disabled={!data}>
              <Download className="size-4" aria-hidden="true" />
              CSV
            </Button>
          </div>
        }
      />

      <div className="flex flex-wrap items-end gap-3">
        <Select
          className="w-56"
          label="Metric"
          value={metric}
          onChange={(event) => set({ metric: event.target.value })}
          options={meters.map((meter) => ({ value: meter.key, label: meter.label }))}
        />
        <Select
          className="w-44"
          label="Group by"
          value={groupBy}
          onChange={(event) => set({ groupBy: event.target.value })}
          options={GROUPINGS}
        />
        <Select
          className="w-44"
          label="Range"
          value={range}
          onChange={(event) => set({ range: event.target.value })}
          options={
            fixed
              ? [
                  {
                    value: 'fixed',
                    label: `${new Date(fixed.from).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} – ${new Date(fixed.to).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`,
                  },
                  ...RANGES,
                ]
              : RANGES
          }
        />
      </div>

      {views.length ? (
        <div className="flex flex-wrap items-center gap-2 text-sm" aria-label="Saved views">
          <span className="text-ink-muted">Saved:</span>
          {views.map((view) => (
            <span
              key={view.name}
              className="inline-flex items-center gap-1 rounded-full border border-line px-2.5 py-0.5"
            >
              <button
                type="button"
                className="text-link hover:underline"
                onClick={() =>
                  view.from
                    ? setParams({ metric: view.metric, groupBy: view.groupBy, from: view.from, to: view.to })
                    : set({ metric: view.metric, groupBy: view.groupBy, range: view.range })
                }
              >
                {view.name}
              </button>
              <button
                type="button"
                onClick={() => forgetView(view.name)}
                aria-label={`Forget ${view.name}`}
                className="text-ink-subtle hover:text-ink"
              >
                <Trash2 className="size-3.5" aria-hidden="true" />
              </button>
            </span>
          ))}
        </div>
      ) : null}

      {explorer.isPending ? (
        <SkeletonRows rows={6} />
      ) : explorer.isError ? (
        <ErrorState error={explorer.error} onRetry={() => explorer.refetch()} />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Card className="p-4">
              <p className="text-xs font-medium text-ink-muted">{data.metric.label}</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-ink">{formatCount(data.total)}</p>
              <p className="mt-0.5 text-xs text-ink-subtle">{data.metric.unit} in the range</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs font-medium text-ink-muted">The range before</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-ink">
                {formatCount(data.previousTotal)}
              </p>
              <p className="mt-0.5 text-xs text-ink-subtle">
                {data.previousTotal
                  ? `${data.total >= data.previousTotal ? '+' : '−'}${Math.abs(Math.round(((data.total - data.previousTotal) / data.previousTotal) * 100))}% now`
                  : 'nothing then'}
              </p>
            </Card>
            {data.charges ? (
              <ChargesCard charges={data.charges} />
            ) : (
              <Card className="p-4">
                <p className="text-xs font-medium text-ink-muted">Detail</p>
                <p className="mt-1 text-2xl font-semibold text-ink">By {data.granularity}</p>
                <p className="mt-0.5 text-xs text-ink-subtle">
                  {data.groups.length} group{data.groups.length === 1 ? '' : 's'}
                </p>
              </Card>
            )}
          </div>

          <ChartCard
            title={`${data.metric.label} by ${data.granularity}`}
            description={
              groupBy === 'none'
                ? undefined
                : `Split by ${GROUPINGS.find((item) => item.value === groupBy)?.label.toLowerCase()}; past six groups, the rest are "Other".`
            }
            chart={
              data.total ? (
                <StackedColumns
                  points={data.points.map((point) => ({
                    label: bucketLabel(point.bucket, data.granularity),
                    values: point.values,
                  }))}
                  series={data.groups.map((group) => ({ key: group.key, label: group.label }))}
                  formatValue={formatCount}
                  ariaLabel={`${data.metric.label} by ${data.granularity}, ${formatCount(data.total)} in total`}
                />
              ) : (
                <p className="text-sm text-ink-muted">Nothing used in this range.</p>
              )
            }
            table={<PointsTable data={data} />}
          />

          <Card className="overflow-hidden">
            <CardHeader
              title="By group"
              description="Each group's share, and how it compares with the range before."
            />
            <CardBody className="p-0">
              <table className="w-full text-sm">
                <caption className="sr-only">Usage by group</caption>
                <thead>
                  <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-subtle">
                    <th className="px-5 py-2 font-medium">Group</th>
                    <th className="px-5 py-2 text-right font-medium">{data.metric.label}</th>
                    <th className="px-5 py-2 text-right font-medium">Share</th>
                    <th className="px-5 py-2 text-right font-medium">Range before</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {data.groups.map((group) => (
                    <tr key={group.key}>
                      <td className="px-5 py-2 text-ink">{group.label}</td>
                      <td className="px-5 py-2 text-right tabular-nums text-ink">
                        {formatCount(group.quantity)}
                      </td>
                      <td className="px-5 py-2 text-right tabular-nums text-ink-muted">
                        {Math.round(group.share * 100)}%
                      </td>
                      <td className="px-5 py-2 text-right tabular-nums text-ink-muted">
                        {formatCount(group.previous)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardBody>
          </Card>
        </>
      )}
    </div>
  );
}

function PointsTable({ data }) {
  return (
    <div className="max-h-80 overflow-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-subtle">
            <th className="py-2 pr-4 font-medium">Period</th>
            {data.groups.map((group) => (
              <th key={group.key} className="py-2 pr-4 text-right font-medium">
                {group.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {data.points.map((point) => (
            <tr key={point.bucket}>
              <td className="py-1.5 pr-4 text-ink">{bucketLabel(point.bucket, data.granularity)}</td>
              {data.groups.map((group) => (
                <td key={group.key} className="py-1.5 pr-4 text-right tabular-nums text-ink-muted">
                  {formatCount(point.values[group.key] ?? 0)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** This month's allowance for the metric and what going over has cost so far. */
function ChargesCard({ charges }) {
  const resets = new Date(charges.periodEnd).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  let detail;
  if (charges.unlimited) detail = 'Unlimited on your plan';
  else if (charges.mode === 'OVERAGE') {
    detail = `${formatCount(charges.used)} of ${formatCount(charges.value)} included · ${money(charges.overagePriceMinor, charges.currency)} per ${formatCount(charges.overageUnit)} over`;
  } else
    {detail = `${formatCount(charges.used)} of ${formatCount(charges.value)} included · stops at the limit`;}
  return (
    <Card className="p-4">
      <p className="text-xs font-medium text-ink-muted">Over-plan charge this month</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-ink">
        {money(charges.overageMinor, charges.currency)}
      </p>
      <p className="mt-0.5 text-xs text-ink-subtle">
        {detail}. Resets {resets}.
      </p>
    </Card>
  );
}
