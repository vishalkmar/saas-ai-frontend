import { Download } from 'lucide-react';
import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';

import { Button } from '@/components/ui/Button.jsx';
import { Card } from '@/components/ui/Card.jsx';
import { PageHeader } from '@/components/ui/PageHeader.jsx';
import { Select } from '@/components/ui/Select.jsx';
import { useToast } from '@/components/ui/feedback.jsx';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import { downloadFile } from '@/lib/api/billing.js';
import { useUsageActivity } from '@/lib/api/usage.js';
import { formatDateTime } from '@/lib/format.js';
import { formatCount } from '@/lib/format-usage.js';

/**
 * Activity (Phase 48.12): who used how much, where, and when — every usage
 * event, newest first, filtered by feature, who and agent. Customers are
 * shown as "a customer", never by name.
 */
const FEATURES = [
  { value: '', label: 'Every feature' },
  { value: 'CHAT', label: 'Chat' },
  { value: 'BOT', label: 'Bots' },
  { value: 'TRAINING', label: 'Training' },
  { value: 'CALLING', label: 'Calling' },
  { value: 'API', label: 'API' },
  { value: 'REPORTS', label: 'Reports' },
  { value: 'INTEGRATION', label: 'Integrations' },
];
const WHO = [
  { value: '', label: 'Anyone' },
  { value: 'MEMBER', label: 'Team members' },
  { value: 'API_KEY', label: 'API keys' },
  { value: 'END_USER', label: 'Customers' },
  { value: 'SYSTEM', label: 'Automatic' },
];

export function ActivityPage() {
  const [params, setParams] = useSearchParams();
  const toast = useToast();
  const filters = useMemo(
    () =>
      Object.fromEntries(
        ['feature', 'actorType', 'agentId', 'metric'].map((key) => [key, params.get(key)]).filter(([, value]) => value),
      ),
    [params],
  );
  const activity = useUsageActivity(filters);

  const set = (key, value) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (value) next.set(key, value);
      else next.delete(key);
      return next;
    });

  async function exportCsv() {
    try {
      await downloadFile('/tenant/usage/activity.csv', 'usage-activity.csv', filters);
    } catch (error) {
      toast.error(error.message, { error });
    }
  }

  const rows = activity.data?.pages.flatMap((page) => page.data) ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Activity"
        description="Every use, newest first: what, how much, by whom, through which agent and feature."
        actions={
          <Button variant="secondary" size="sm" onClick={exportCsv}>
            <Download className="size-4" aria-hidden="true" />
            CSV
          </Button>
        }
      />
      <div className="flex flex-wrap items-end gap-3">
        <Select className="w-44" label="Feature" value={filters.feature ?? ''} onChange={(event) => set('feature', event.target.value)} options={FEATURES} />
        <Select className="w-44" label="Who" value={filters.actorType ?? ''} onChange={(event) => set('actorType', event.target.value)} options={WHO} />
        {filters.agentId ? (
          <Button variant="ghost" size="sm" onClick={() => set('agentId', '')}>
            Show every agent
          </Button>
        ) : null}
      </div>

      {activity.isPending ? (
        <SkeletonRows rows={8} />
      ) : activity.isError ? (
        <ErrorState error={activity.error} onRetry={() => activity.refetch()} />
      ) : rows.length === 0 ? (
        <Card>
          <EmptyState title="Nothing here yet" description="Usage appears as your agents answer, learn and call." />
        </Card>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">Usage activity</caption>
            <thead>
              <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-subtle">
                <th className="px-4 py-2.5 font-medium">When</th>
                <th className="px-4 py-2.5 font-medium">What</th>
                <th className="px-4 py-2.5 text-right font-medium">How much</th>
                <th className="px-4 py-2.5 font-medium">Who</th>
                <th className="px-4 py-2.5 font-medium">Agent</th>
                <th className="px-4 py-2.5 font-medium">Feature</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((row) => (
                <tr key={row.id}>
                  <td className="whitespace-nowrap px-4 py-2 text-ink-muted">{formatDateTime(row.at)}</td>
                  <td className="px-4 py-2 text-ink">
                    {row.metricLabel}
                    {row.channel ? <span className="ml-1.5 text-xs text-ink-subtle">{row.channel}</span> : null}
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums text-ink">
                    {formatCount(row.quantity)} <span className="text-xs text-ink-subtle">{row.unit}</span>
                  </td>
                  <td className="px-4 py-2 text-ink-muted">{row.who.name}</td>
                  <td className="px-4 py-2 text-ink-muted">{row.agent?.name ?? '—'}</td>
                  <td className="px-4 py-2 text-ink-muted">{FEATURES.find((item) => item.value === row.feature)?.label ?? row.feature}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {activity.hasNextPage ? (
            <div className="border-t border-line p-3 text-center">
              <Button variant="secondary" size="sm" onClick={() => activity.fetchNextPage()} disabled={activity.isFetchingNextPage}>
                {activity.isFetchingNextPage ? 'Loading…' : 'Show older'}
              </Button>
            </div>
          ) : null}
        </Card>
      )}
    </div>
  );
}
