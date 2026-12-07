import { useState } from 'react';
import { Activity } from 'lucide-react';

import { Badge } from '@/components/ui/Badge.jsx';
import { DataTable } from '@/components/ui/DataTable.jsx';
import { EmptyState } from '@/components/ui/states.jsx';
import { formatDateTime } from '@/lib/format.js';
import { CHANNEL_LABELS, useBotSessions } from '@/lib/api/bots.js';

import { NODE_CATALOG } from './node-catalog.js';

/**
 * The Logs tab (Phase 38): every real run of this bot, newest first, and for
 * each one the steps it took — which is how "why did this customer get that
 * message?" gets answered.
 */

const STATUS_TONE = { ACTIVE: 'info', COMPLETED: 'success', EXPIRED: 'warning', FAILED: 'danger', STOPPED: 'neutral' };

export function BotLogs({ bot, nodes }) {
  const [includeTests, setIncludeTests] = useState(true);
  const sessions = useBotSessions(bot.id, { includeTests });
  const [selectedId, setSelectedId] = useState(null);
  const selected = sessions.data?.find((session) => session.id === selectedId) ?? null;
  const labelOf = (nodeId) => {
    const node = nodes.find((candidate) => candidate.id === nodeId);
    return node ? node.data?.label || NODE_CATALOG[node.type]?.label : nodeId;
  };

  return (
    <div className="grid gap-4 p-4 sm:p-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <section aria-label="Sessions" className="overflow-hidden rounded-card border border-line bg-surface-raised">
        <header className="border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold text-ink">Sessions</h2>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-ink-muted">Newest first. Refreshes every 15 seconds.</p>
            <label className="inline-flex items-center gap-1.5 text-xs text-ink">
              <input
                type="checkbox"
                className="size-3.5 accent-brand-600"
                checked={includeTests}
                onChange={(event) => setIncludeTests(event.target.checked)}
              />
              Show test chat runs
            </label>
          </div>
        </header>
        <DataTable
          caption="Bot sessions"
          rows={sessions.data}
          loading={sessions.isLoading}
          error={sessions.error}
          onRetry={sessions.refetch}
          rowKey={(session) => session.id}
          empty={{ title: 'No sessions yet', description: 'Runs from the Test chat, and from contacts once the bot is published on a connected channel, appear here.' }}
          columns={[
            {
              key: 'contact',
              header: 'Contact',
              render: (session) => (
                <button type="button" onClick={() => setSelectedId(session.id)} className="text-left font-medium text-link hover:underline">
                  {session.contactName || session.contactId}
                  <span className="block text-xs font-normal text-ink-muted">{session.contactId}</span>
                </button>
              ),
            },
            {
              key: 'channel',
              header: 'Channel',
              render: (session) =>
                session.channel === 'PLAYGROUND' ? (
                  <Badge tone="info">Test chat</Badge>
                ) : (
                  (CHANNEL_LABELS[session.channel] ?? session.channel)
                ),
            },
            { key: 'status', header: 'Status', render: (session) => <Badge tone={STATUS_TONE[session.status]}>{session.status.toLowerCase()}</Badge> },
            { key: 'version', header: 'Version', render: (session) => `v${session.botVersion}` },
            {
              key: 'startedAt',
              header: 'Started',
              sortValue: (session) => session.startedAt,
              render: (session) => <span className="whitespace-nowrap">{formatDateTime(session.startedAt)}</span>,
            },
          ]}
        />
      </section>

      <section aria-label="Session detail" className="rounded-card border border-line bg-surface-raised">
        {selected ? (
          <div className="space-y-3 p-4">
            <header>
              <h2 className="text-sm font-semibold text-ink">{selected.contactName || selected.contactId}</h2>
              <p className="text-xs text-ink-muted">
                {formatDateTime(selected.startedAt)} · {selected.status.toLowerCase()}
                {selected.error ? ` · ${selected.error}` : ''}
              </p>
            </header>
            <ol className="space-y-1.5 border-l border-line pl-4 text-xs">
              {(selected.log ?? []).map((entry, index) => (
                <li key={index} className="relative">
                  <span className="absolute -left-[1.3rem] top-1 size-2 rounded-full bg-brand-500" aria-hidden="true" />
                  <span className="text-ink-subtle">{entry.at ? new Date(entry.at).toLocaleTimeString() : ''} </span>
                  <LogLine entry={entry} labelOf={labelOf} />
                </li>
              ))}
            </ol>
            {selected.variables && Object.keys(selected.variables).length > 0 ? (
              <details>
                <summary className="cursor-pointer text-xs text-ink-muted">Variables</summary>
                <pre className="mt-2 max-h-48 overflow-auto rounded-lg bg-surface-sunken p-2 font-mono text-[11px] text-ink">
                  {JSON.stringify(selected.variables, null, 2)}
                </pre>
              </details>
            ) : null}
          </div>
        ) : (
          <EmptyState icon={Activity} title="Pick a session" description="Its steps, messages and variables show here." />
        )}
      </section>
    </div>
  );
}

function LogLine({ entry, labelOf }) {
  switch (entry.kind) {
    case 'start':
      return <span className="text-ink">Started by “{entry.text}”</span>;
    case 'in':
      return <span className="text-ink">Contact: {entry.text || '(tapped)'}</span>;
    case 'out':
      return <span className="text-ink">Sent ({entry.message?.type}) from {labelOf(entry.nodeId)}</span>;
    case 'step':
      return (
        <span className="text-ink">
          {labelOf(entry.nodeId)}
          {entry.handle ? <span className="text-ink-muted"> → {entry.handle}</span> : null}
          {entry.status !== undefined ? <span className="text-ink-muted"> · HTTP {entry.status ?? '—'} in {entry.durationMs} ms</span> : null}
          {entry.error ? <span className="text-danger"> · {entry.error}</span> : null}
        </span>
      );
    case 'retry':
      return <span className="text-ink-muted">Asked {labelOf(entry.nodeId)} again — the reply did not fit</span>;
    case 'error':
      return <span className="text-danger">Failed at {labelOf(entry.nodeId)}: {entry.message}</span>;
    case 'end':
      return <span className="text-ink-muted">End of flow</span>;
    default:
      return <span className="text-ink-muted">{entry.kind}</span>;
  }
}
