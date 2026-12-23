import { useQueryClient } from '@tanstack/react-query';
import { Minus, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { RankedBars, StackedColumns } from '@/components/charts/UsageCharts.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '@/components/ui/Card.jsx';
import { DataTable } from '@/components/ui/DataTable.jsx';
import { PageHeader } from '@/components/ui/PageHeader.jsx';
import { Select } from '@/components/ui/Select.jsx';
import { useConfirm, useToast } from '@/components/ui/feedback.jsx';
import { ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import { CATEGORY_LABELS, ChartCard, StatTile } from '@/components/usage/UsageBits.jsx';
import { api } from '@/lib/api-client.js';
import { useStorage } from '@/lib/api/usage.js';
import { formatBytes, formatDate, formatDateTime } from '@/lib/format.js';
import { formatCount } from '@/lib/format-usage.js';
import { useCan } from '@/lib/permissions.js';

/**
 * Storage (Phase 48.10): every byte the workspace keeps, explained — by what it
 * is, what kind of content, which agent and who added it; how it grew; the
 * largest items, with a way to free space; and what changed lately.
 */

/** Fixed order, so a category keeps its colour on every chart. */
const CATEGORY_ORDER = ['TRAINING_FILE', 'LEARNED_TEXT', 'VECTORS', 'PARSED_COPY', 'BOT_MEDIA', 'CONVERSATIONS', 'CALL_RECORDING', 'REPORT', 'BOT_FLOW', 'BRANDING'];

const CATEGORY_HELP = {
  TRAINING_FILE: 'The files you uploaded, kept so they can be learned again. Delete a source to free it.',
  LEARNED_TEXT: 'The passages your agents read from. Shrinks when you remove sources or tables.',
  VECTORS: 'The numbers the AI uses to find the right passage, about 8 KB per passage.',
  PARSED_COPY: 'The text taken out of each source, kept for review and re-learning.',
  BOT_MEDIA: 'Pictures, PDFs and audio used in bot flows.',
  CONVERSATIONS: 'Every message your agents exchanged.',
  CALL_RECORDING: 'Recordings of voice calls.',
  REPORT: 'Generated reports, kept until they expire.',
  BOT_FLOW: 'Your published bot flows.',
  BRANDING: 'Logos and images for your workspace.',
};

const CLASS_LABELS = {
  PDF: 'PDF',
  DOCUMENT: 'Word documents',
  SPREADSHEET: 'Spreadsheets',
  PRESENTATION: 'Presentations',
  IMAGE: 'Images',
  AUDIO: 'Audio',
  VIDEO: 'Video',
  WEB_PAGE: 'Web pages',
  TEXT: 'Text',
  DATABASE: 'Database tables',
  RECORD: 'Synced records',
  JSON: 'Structured data',
  OTHER: 'Other',
};

export function StoragePage() {
  const [agentId, setAgentId] = useState('');
  const storage = useStorage({ agentId: agentId || undefined });
  const confirm = useConfirm();
  const toast = useToast();
  const queryClient = useQueryClient();
  const mayDelete = useCan()('knowledge:delete');

  if (storage.isPending) return <SkeletonRows rows={10} />;
  if (storage.isError) return <ErrorState error={storage.error} onRetry={() => storage.refetch()} />;

  const { breakdown, growth, largest, recent, limit } = storage.data;
  const categories = CATEGORY_ORDER.filter((key) => breakdown.byCategory.some((row) => row.category === key));
  const first = growth[0]?.totalBytes ?? 0;
  const last = growth.at(-1)?.totalBytes ?? breakdown.totalBytes;
  const free = limit.unlimited ? null : Math.max(0, limit.value - breakdown.totalBytes);
  const agents = breakdown.byAgent.filter((row) => row.agentId);

  async function remove(item) {
    const ok = await confirm({
      title: `Delete ${item.name ?? 'this item'}?`,
      description:
        item.ownerType === 'data_source'
          ? 'The source, what was learned from it and its search index are removed. Your agent stops using it. The space comes back at once.'
          : 'The file is removed and the space comes back at once.',
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    try {
      await api.delete(item.ownerType === 'data_source' ? `/tenant/data-sources/${item.ownerId}` : `/reports/${item.ownerId}`);
      toast.success(`${item.name ?? 'Item'} deleted. ${formatBytes(item.bytes)} freed.`);
      await queryClient.invalidateQueries({ queryKey: ['usage'] });
    } catch (error) {
      toast.error(error.message, { error });
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Storage"
        description="Everything your workspace keeps: files, what was learned from them, the search index, media, recordings and reports."
        actions={
          agents.length > 1 ? (
            <Select
              label="Agent"
              hideLabel
              value={agentId}
              onChange={(event) => setAgentId(event.target.value)}
              options={[{ value: '', label: 'All agents' }, ...agents.map((row) => ({ value: row.agentId, label: row.name }))]}
            />
          ) : null
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="Stored" value={formatBytes(breakdown.totalBytes)} hint={limit.unlimited ? 'no limit' : `of ${formatBytes(limit.value)}`} />
        <StatTile label="Free" value={free === null ? 'Unlimited' : formatBytes(free)} hint={free === null ? null : `${Math.round((free / Math.max(limit.value, 1)) * 100)}% of your plan`} />
        <StatTile label="Items" value={formatCount(breakdown.objects)} hint="files, sources, media and more" />
        <StatTile
          label={`Change in ${growth.length || 30} days`}
          value={
            <span className="inline-flex items-center gap-1">
              {last >= first ? <Plus className="size-4" aria-hidden="true" /> : <Minus className="size-4" aria-hidden="true" />}
              {formatBytes(Math.abs(last - first))}
            </span>
          }
          hint={growth.some((day) => day.approximate) ? 'earlier days estimated from when items were added' : null}
        />
      </div>

      <ChartCard
        title="Storage over time"
        description="What was stored at the end of each day, by what it is."
        chart={
          growth.length ? (
            <StackedColumns
              points={growth.map((day) => ({ label: formatDate(day.day), values: day.byCategory }))}
              series={categories.map((key) => ({ key, label: CATEGORY_LABELS[key] }))}
              formatValue={formatBytes}
              limit={limit.unlimited ? null : limit.value}
              ariaLabel={`Storage over the last ${growth.length} days, now ${formatBytes(last)}`}
            />
          ) : (
            <p className="text-sm text-ink-muted">The first daily snapshot is taken tonight.</p>
          )
        }
        table={
          <div className="max-h-72 overflow-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-subtle">
                  <th className="py-2 pr-4 font-medium">Day</th>
                  {categories.map((key) => (
                    <th key={key} className="py-2 pr-4 text-right font-medium">
                      {CATEGORY_LABELS[key]}
                    </th>
                  ))}
                  <th className="py-2 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {growth.map((day) => (
                  <tr key={day.day}>
                    <td className="py-1.5 pr-4 text-ink">{formatDate(day.day)}</td>
                    {categories.map((key) => (
                      <td key={key} className="py-1.5 pr-4 text-right tabular-nums text-ink-muted">
                        {formatBytes(day.byCategory[key] ?? 0)}
                      </td>
                    ))}
                    <td className="py-1.5 text-right tabular-nums text-ink">{formatBytes(day.totalBytes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        }
      />

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="By what it is" />
          <CardBody>
            <RankedBars
              ariaLabel="Storage by category"
              formatValue={formatBytes}
              rows={breakdown.byCategory.map((row) => ({ key: row.category, label: CATEGORY_LABELS[row.category] ?? row.category, value: row.bytes }))}
            />
            <dl className="mt-5 space-y-2 border-t border-line pt-4 text-xs">
              {categories.map((key) => (
                <div key={key}>
                  <dt className="inline font-medium text-ink">{CATEGORY_LABELS[key]}: </dt>
                  <dd className="inline text-ink-muted">{CATEGORY_HELP[key]}</dd>
                </div>
              ))}
            </dl>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="By type of content" />
          <CardBody>
            <RankedBars
              ariaLabel="Storage by type of content"
              formatValue={formatBytes}
              rows={breakdown.byContentClass.map((row) => ({ key: row.contentClass, label: CLASS_LABELS[row.contentClass] ?? row.contentClass, value: row.bytes }))}
            />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="By agent" />
          <CardBody>
            <RankedBars
              ariaLabel="Storage by agent"
              formatValue={formatBytes}
              rows={breakdown.byAgent.map((row) => ({ key: row.agentId ?? 'none', label: row.name, note: row.deleted ? 'deleted agent' : undefined, value: row.bytes }))}
            />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="By who added it" />
          <CardBody>
            <RankedBars
              ariaLabel="Storage by who added it"
              formatValue={formatBytes}
              rows={breakdown.byPerson.map((row) => ({ key: `${row.type}:${row.id ?? ''}`, label: row.name, value: row.bytes }))}
            />
          </CardBody>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <CardHeader title="Largest items" description="The quickest way to free space." />
        <DataTable
          caption="Largest stored items"
          rows={largest}
          rowKey={(item) => item.id}
          empty={{ title: 'Nothing stored yet', description: 'Add a document or a website in the Training Studio.' }}
          columns={[
            { key: 'name', header: 'Item', render: (item) => <span className="font-medium text-ink">{item.name ?? 'Untitled'}</span> },
            { key: 'category', header: 'What it is', render: (item) => CATEGORY_LABELS[item.category] ?? item.category },
            { key: 'type', header: 'Type', render: (item) => CLASS_LABELS[item.contentClass] ?? item.contentClass },
            { key: 'added', header: 'Added', sortValue: (item) => item.createdAt, render: (item) => formatDate(item.createdAt) },
            { key: 'bytes', header: 'Size', align: 'right', sortValue: (item) => item.bytes, render: (item) => <span className="tabular-nums">{formatBytes(item.bytes)}</span> },
            {
              key: 'actions',
              header: <span className="sr-only">Actions</span>,
              render: (item) =>
                item.ownerType === 'data_source' ? (
                  <span className="flex justify-end gap-2">
                    <Link className="text-sm text-link hover:underline" to="/app/training">
                      Open
                    </Link>
                    {mayDelete ? (
                      <Button size="sm" variant="ghost" onClick={() => remove(item)}>
                        Delete
                      </Button>
                    ) : null}
                  </span>
                ) : item.ownerType === 'report' && mayDelete ? (
                  <span className="flex justify-end">
                    <Button size="sm" variant="ghost" onClick={() => remove(item)}>
                      Delete
                    </Button>
                  </span>
                ) : null,
            },
          ]}
        />
      </Card>

      <Card>
        <CardHeader title="Recent changes" />
        <CardBody>
          {recent.length ? (
            <ol className="space-y-2 text-sm">
              {recent.map((change) => (
                <li key={`${change.change}-${change.id}`} className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-ink">
                    {change.change === 'added' ? 'Added' : 'Removed'} {change.name ?? CATEGORY_LABELS[change.category]}{' '}
                    <span className="text-ink-muted">({CATEGORY_LABELS[change.category] ?? change.category})</span>
                  </span>
                  <span className="text-xs text-ink-muted">
                    {change.change === 'added' ? '+' : '−'}
                    {formatBytes(change.bytes)} · {formatDateTime(change.at)}
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-ink-muted">No changes yet.</p>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
