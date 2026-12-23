import { Link, useParams } from 'react-router-dom';

import { LineChart } from '@/components/charts/Chart.jsx';
import { RankedBars } from '@/components/charts/UsageCharts.jsx';
import { Card, CardBody, CardHeader } from '@/components/ui/Card.jsx';
import { DataTable } from '@/components/ui/DataTable.jsx';
import { PageHeader } from '@/components/ui/PageHeader.jsx';
import { ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import { CATEGORY_LABELS, ChartCard, StatTile } from '@/components/usage/UsageBits.jsx';
import { useAgentUsage, useAgentsUsage } from '@/lib/api/usage.js';
import { formatBytes, formatDate } from '@/lib/format.js';
import { formatCount } from '@/lib/format-usage.js';

/**
 * Agents (Phase 48.12): what each agent used this month and what it stores,
 * side by side; open one for its own numbers.
 */
function Bar({ value, max }) {
  return (
    <span className="mt-1 block h-1.5 w-full rounded-full bg-surface-sunken" aria-hidden="true">
      <span className="block h-full rounded-full" style={{ width: `${max ? (value / max) * 100 : 0}%`, background: 'var(--viz-1)' }} />
    </span>
  );
}

export function AgentsUsagePage() {
  const { id } = useParams();
  return id ? <AgentDetail id={id} /> : <AgentList />;
}

function AgentList() {
  const usage = useAgentsUsage();
  if (usage.isPending) return <SkeletonRows rows={6} />;
  if (usage.isError) return <ErrorState error={usage.error} onRetry={() => usage.refetch()} />;

  const { agents, period } = usage.data;
  const max = (key) => Math.max(0, ...agents.map((agent) => (key === 'storage' ? agent.storageBytes : (agent.usage[key] ?? 0))));
  const cell = (key, format) => ({
    key,
    header: { MESSAGES: 'Messages', API_CALLS: 'API calls', CALL_MINUTES: 'Call minutes', storage: 'Storage' }[key],
    align: 'right',
    sortValue: (agent) => (key === 'storage' ? agent.storageBytes : (agent.usage[key] ?? 0)),
    render: (agent) => {
      const value = key === 'storage' ? agent.storageBytes : (agent.usage[key] ?? 0);
      return (
        <span className="block min-w-24">
          <span className="tabular-nums">{format(value)}</span>
          <Bar value={value} max={max(key)} />
        </span>
      );
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader title="Agents" description={`What each agent used since ${formatDate(period.start)}, and what it stores. Deleted agents stay while their history does.`} />
      <Card className="overflow-hidden">
        <DataTable
          caption="Usage by agent"
          rows={agents}
          rowKey={(agent) => agent.id ?? 'none'}
          empty={{ title: 'No agents yet', description: 'Create an agent to see its usage here.' }}
          columns={[
            {
              key: 'name',
              header: 'Agent',
              sortValue: (agent) => agent.name.toLowerCase(),
              render: (agent) =>
                agent.id ? (
                  <Link to={`/app/usage/agents/${agent.id}`} className="font-medium text-link hover:underline">
                    {agent.name}
                    {agent.deleted ? <span className="ml-1.5 text-xs text-ink-subtle">deleted</span> : null}
                  </Link>
                ) : (
                  <span className="text-ink-muted">{agent.name}</span>
                ),
            },
            cell('MESSAGES', formatCount),
            cell('API_CALLS', formatCount),
            cell('CALL_MINUTES', formatCount),
            cell('storage', formatBytes),
          ]}
        />
      </Card>
    </div>
  );
}

const FEATURE_LABELS = { CHAT: 'Chat', BOT: 'Bots', TRAINING: 'Training', CALLING: 'Calling', API: 'API', REPORTS: 'Reports', INBOX: 'Inbox', INTEGRATION: 'Integrations', SYSTEM: 'System' };
const SOURCE_LABELS = { PDF: 'PDFs', DOCX: 'Word', XLSX: 'Excel', CSV: 'CSV', PPTX: 'PowerPoint', IMAGE: 'Images', AUDIO: 'Audio', VIDEO: 'Video', WEBPAGE: 'Websites', RAW_TEXT: 'Text', HTML_SNIPPET: 'HTML', RECORD: 'Synced records', DATABASE_TABLE: 'Database tables' };

function AgentDetail({ id }) {
  const usage = useAgentUsage(id);
  if (usage.isPending) return <SkeletonRows rows={8} />;
  if (usage.isError) return <ErrorState error={usage.error} onRetry={() => usage.refetch()} />;

  const { agent, period, totals, byFeature, daily, storage, sources } = usage.data;
  return (
    <div className="space-y-6">
      <PageHeader
        title={agent.name}
        description={`Usage since ${formatDate(period.start)}${agent.deleted ? ' — this agent was deleted; its history stays.' : '.'}`}
        back={{ to: '/app/usage/agents', label: 'Agents' }}
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatTile label="Messages" value={formatCount(totals.MESSAGES ?? 0)} />
        <StatTile label="API calls" value={formatCount(totals.API_CALLS ?? 0)} />
        <StatTile label="Call minutes" value={formatCount(totals.CALL_MINUTES ?? 0)} />
        <StatTile label="AI tokens" value={formatCount((totals.TOKENS_IN ?? 0) + (totals.TOKENS_OUT ?? 0))} hint="read and written" />
        <StatTile label="Storage" value={formatBytes(storage.totalBytes)} />
      </div>

      <ChartCard
        title="Messages per day"
        chart={
          daily.length ? (
            <LineChart points={daily.map((point) => ({ label: point.day.slice(5), value: point.value }))} formatValue={formatCount} ariaLabel={`Messages per day for ${agent.name}`} />
          ) : (
            <p className="text-sm text-ink-muted">No messages this month yet.</p>
          )
        }
        table={
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-subtle">
                <th className="py-2 pr-4 font-medium">Day</th>
                <th className="py-2 text-right font-medium">Messages</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {daily.map((point) => (
                <tr key={point.day}>
                  <td className="py-1.5 pr-4">{formatDate(point.day)}</td>
                  <td className="py-1.5 text-right tabular-nums">{formatCount(point.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        }
      />

      <div className="grid gap-6 xl:grid-cols-3">
        <Card>
          <CardHeader title="Where its work came from" description="Messages and AI input by feature." />
          <CardBody>
            <RankedBars ariaLabel="Usage by feature" formatValue={formatCount} rows={Object.entries(byFeature).map(([key, value]) => ({ key, label: FEATURE_LABELS[key] ?? key, value }))} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="What it stores" />
          <CardBody>
            <RankedBars ariaLabel="Agent storage by category" formatValue={formatBytes} rows={storage.byCategory.map((row) => ({ key: row.category, label: CATEGORY_LABELS[row.category] ?? row.category, value: row.bytes }))} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="What it learned from" />
          <CardBody>
            <RankedBars ariaLabel="Training sources by type" formatValue={formatCount} rows={Object.entries(sources).map(([key, value]) => ({ key, label: SOURCE_LABELS[key] ?? key, value }))} />
          </CardBody>
        </Card>
      </div>
      <p className="text-sm">
        <Link className="text-link hover:underline" to={`/app/usage/activity?agentId=${agent.id}`}>
          See this agent&apos;s activity
        </Link>
      </p>
    </div>
  );
}
