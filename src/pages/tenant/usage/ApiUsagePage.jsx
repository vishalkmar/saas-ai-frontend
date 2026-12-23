import { Link } from 'react-router-dom';

import { RankedBars, StackedColumns } from '@/components/charts/UsageCharts.jsx';
import { Card, CardBody, CardHeader } from '@/components/ui/Card.jsx';
import { DataTable } from '@/components/ui/DataTable.jsx';
import { PageHeader } from '@/components/ui/PageHeader.jsx';
import { ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import { ChartCard, Meter, StatTile } from '@/components/usage/UsageBits.jsx';
import { useApiUsage } from '@/lib/api/usage.js';
import { formatDate, formatDateTime } from '@/lib/format.js';
import { formatCount } from '@/lib/format-usage.js';

/**
 * API usage (Phase 48.13): calls this month against the plan, and the last
 * seven days of requests — errors, speed, the busiest minute, by key, by
 * route, and the latest calls.
 */
const STATUS_SERIES = [
  { key: 'ok', label: 'Succeeded' },
  { key: 'client', label: 'Refused (4xx)' },
  { key: 'server', label: 'Failed on our side (5xx)' },
];

export function ApiUsagePage() {
  const usage = useApiUsage();
  if (usage.isPending) return <SkeletonRows rows={8} />;
  if (usage.isError) return <ErrorState error={usage.error} onRetry={() => usage.refetch()} />;

  const { month, week, daily, byKey, byRoute, recent } = usage.data;
  const percent = month.limit.unlimited || !month.limit.value ? null : Math.round((month.used / month.limit.value) * 100);

  return (
    <div className="space-y-6">
      <PageHeader
        title="API usage"
        description="Calls made with your API keys and SDKs. Counts are written every few seconds; request details are kept for 7 days."
        actions={
          <Link to="/app/api-keys" className="text-sm text-link hover:underline">
            Manage API keys
          </Link>
        }
      />

      <Card>
        <CardBody>
          <Meter
            limit={{
              key: 'api_calls_per_period',
              label: 'API calls this month',
              unit: 'calls',
              kind: 'period',
              value: month.limit.value,
              unlimited: month.limit.unlimited,
              mode: month.limit.mode,
              used: month.used,
              percentUsed: percent,
            }}
          />
        </CardBody>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="Calls, last 7 days" value={formatCount(week.calls)} />
        <StatTile label="Failed on our side" value={`${(week.errorRate * 100).toFixed(week.errorRate && week.errorRate < 0.01 ? 2 : 1)}%`} hint={`${formatCount(week.clientErrors)} refused for bad input or limits`} />
        <StatTile label="95% answered within" value={`${formatCount(week.p95Ms)} ms`} />
        <StatTile label="Busiest minute" value={formatCount(week.peakPerMinute)} hint="calls in one minute" />
      </div>

      <ChartCard
        title="Calls per day"
        description="By how they ended."
        chart={
          daily.length ? (
            <StackedColumns
              points={daily.map((day) => ({ label: formatDate(day.day), values: day }))}
              series={STATUS_SERIES}
              formatValue={formatCount}
              ariaLabel={`API calls per day for the last 7 days, ${formatCount(week.calls)} in total`}
            />
          ) : (
            <p className="text-sm text-ink-muted">No API calls in the last 7 days.</p>
          )
        }
        table={
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-subtle">
                <th className="py-2 pr-4 font-medium">Day</th>
                {STATUS_SERIES.map((series) => (
                  <th key={series.key} className="py-2 pr-4 text-right font-medium">
                    {series.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {daily.map((day) => (
                <tr key={day.day}>
                  <td className="py-1.5 pr-4">{formatDate(day.day)}</td>
                  {STATUS_SERIES.map((series) => (
                    <td key={series.key} className="py-1.5 pr-4 text-right tabular-nums">
                      {formatCount(day[series.key])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        }
      />

      <div className="grid gap-6 xl:grid-cols-2">
        <Card className="overflow-hidden">
          <CardHeader title="By key" />
          <DataTable
            caption="API calls by key"
            rows={byKey}
            rowKey={(key) => key.id}
            empty={{ title: 'No API keys yet', description: 'Create one on API Keys & SDK.' }}
            columns={[
              { key: 'name', header: 'Key', render: (key) => <span className="text-ink">{key.name}{key.revoked ? <span className="ml-1.5 text-xs text-ink-subtle">revoked</span> : null}</span> },
              { key: 'month', header: 'This month', align: 'right', sortValue: (key) => key.callsThisMonth, render: (key) => formatCount(key.callsThisMonth) },
              { key: 'errors', header: 'Errors (7 days)', align: 'right', sortValue: (key) => key.errorsThisWeek, render: (key) => formatCount(key.errorsThisWeek) },
              { key: 'last', header: 'Last used', render: (key) => (key.lastUsedAt ? formatDateTime(key.lastUsedAt) : 'Never') },
            ]}
          />
        </Card>
        <Card>
          <CardHeader title="By route" description="Last 7 days." />
          <CardBody>
            <RankedBars ariaLabel="API calls by route" formatValue={formatCount} rows={byRoute.map((row) => ({ key: row.route, label: row.route, note: `${formatCount(row.p95)} ms p95`, value: row.calls }))} />
          </CardBody>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <CardHeader title="Latest requests" />
        <DataTable
          caption="Latest API requests"
          rows={recent}
          rowKey={(row) => `${row.at}-${row.route}-${row.durationMs}`}
          empty={{ title: 'No requests yet', description: 'Requests appear here a few seconds after they are made.' }}
          columns={[
            { key: 'at', header: 'When', render: (row) => formatDateTime(row.at) },
            { key: 'key', header: 'Key', render: (row) => row.key ?? '—' },
            { key: 'route', header: 'Route', render: (row) => <code className="text-xs">{row.method} {row.route}</code> },
            { key: 'status', header: 'Status', align: 'right', render: (row) => <span className={row.status >= 500 ? 'text-danger' : row.status >= 400 ? 'text-warning' : 'text-ink'}>{row.status}</span> },
            { key: 'ms', header: 'Time', align: 'right', render: (row) => `${formatCount(row.durationMs)} ms` },
          ]}
        />
      </Card>
    </div>
  );
}
