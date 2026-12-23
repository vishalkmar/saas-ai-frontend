import { AlertTriangle, CheckCircle2, Infinity as InfinityIcon, OctagonAlert } from 'lucide-react';
import { useId, useState } from 'react';

import { Card, CardBody, CardHeader } from '@/components/ui/Card.jsx';
import { formatBytes, money } from '@/lib/format.js';
import { formatCount, formatLimit } from '@/lib/format-usage.js';

/**
 * The pieces every usage page is built from (Phase 48.9): stat tiles, meters,
 * meter lists, a chart card that can always show its table, and a segmented
 * bar for one whole split into parts. Status is never colour alone: each
 * state has an icon and words.
 */

/** A value in the limit's unit. */
export function formatUsed(value, unit) {
  if (value === null || value === undefined) return '—';
  return unit === 'bytes' ? formatBytes(value) : formatCount(value);
}

/** What a limit's state is, in words, with its tone and icon. */
export function limitState(limit) {
  if (!limit || limit.unlimited) return { tone: 'neutral', label: 'Unlimited', icon: InfinityIcon, bar: 'bg-brand-500' };
  const percent = limit.percentUsed ?? 0;
  if (percent >= 100 && limit.mode === 'OVERAGE') {
    return { tone: 'warning', label: 'Over plan, billed', icon: AlertTriangle, bar: 'bg-warning' };
  }
  if (percent >= 100 && limit.mode === 'SOFT') return { tone: 'warning', label: 'Over plan', icon: AlertTriangle, bar: 'bg-warning' };
  if (percent >= 100) return { tone: 'danger', label: 'Limit reached', icon: OctagonAlert, bar: 'bg-danger' };
  if (percent >= 80) return { tone: 'warning', label: 'Near limit', icon: AlertTriangle, bar: 'bg-warning' };
  return { tone: 'ok', label: 'Within plan', icon: CheckCircle2, bar: 'bg-brand-500' };
}

const TONE_TEXT = { ok: 'text-success', warning: 'text-warning', danger: 'text-danger', neutral: 'text-ink-muted' };

/** One headline number. */
export function StatTile({ label, value, hint, children }) {
  return (
    <Card className="p-4">
      <p className="text-xs font-medium text-ink-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-ink">{value}</p>
      {hint ? <p className="mt-0.5 text-xs text-ink-subtle">{hint}</p> : null}
      {children}
    </Card>
  );
}

/** One limit as a bar, with "used of limit" and what happens at the limit. */
export function Meter({ limit, compact = false }) {
  const state = limitState(limit);
  const Icon = state.icon;
  const percent = Math.min(100, limit?.percentUsed ?? 0);
  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="text-sm font-medium text-ink">{limit.label}</span>
        <span className="text-sm tabular-nums text-ink-muted">
          {limit.used === null || limit.used === undefined
            ? formatLimit(limit, { unit: limit.unit }, { withOverage: false })
            : limit.unlimited
              ? `${formatUsed(limit.used, limit.unit)} · unlimited`
              : `${formatUsed(limit.used, limit.unit)} of ${formatLimit(limit, { unit: limit.unit }, { withOverage: false })}`}
        </span>
      </div>
      {!limit.unlimited && limit.used !== null && limit.used !== undefined ? (
        <div
          className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-sunken"
          role="progressbar"
          aria-label={`${limit.label} used`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          aria-valuetext={`${limit.percentUsed ?? 0}% used — ${state.label}`}
        >
          <div className={`h-full rounded-full ${state.bar}`} style={{ width: `${percent}%` }} />
        </div>
      ) : null}
      {compact ? null : (
        <p className={`mt-1 flex items-center gap-1 text-xs ${TONE_TEXT[state.tone]}`}>
          <Icon className="size-3.5" aria-hidden="true" />
          {state.label}
          <span className="text-ink-subtle">· {atLimit(limit)}</span>
        </p>
      )}
    </div>
  );
}

/** What happens at the limit, said plainly. */
export function atLimit(limit) {
  if (limit.unlimited) return 'no limit';
  if (limit.kind === 'per_item') return 'larger ones are refused';
  if (limit.mode === 'OVERAGE') return `going over is billed at ${money(limit.overagePriceMinor)} per ${formatCount(limit.overageUnit)}`;
  if (limit.mode === 'SOFT') return 'going over is allowed, with a warning';
  if (limit.kind === 'period') return 'stops until next month or an upgrade';
  return 'adding more stops until you remove some or upgrade';
}

/** Several limits, one row each, bars aligned. */
export function MeterList({ limits, renderActions }) {
  return (
    <ul className="divide-y divide-line">
      {limits.map((limit) => (
        <li key={limit.key} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:gap-6">
          <div className="min-w-0 flex-1">
            <Meter limit={limit} />
          </div>
          {renderActions ? <div className="flex shrink-0 gap-3 text-sm">{renderActions(limit)}</div> : null}
        </li>
      ))}
    </ul>
  );
}

/** A chart with its numbers one click away, always. */
export function ChartCard({ title, description, chart, table }) {
  const [view, setView] = useState('chart');
  const id = useId();
  return (
    <Card>
      <CardHeader
        title={title}
        description={description}
        action={
          <div className="inline-flex rounded-lg border border-line p-0.5 text-xs" role="group" aria-label={`${title}: show as`}>
            {[
              ['chart', 'Chart'],
              ['table', 'Table'],
            ].map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={view === value}
                onClick={() => setView(value)}
                className={`rounded-md px-2.5 py-1 ${view === value ? 'bg-surface-sunken font-medium text-ink' : 'text-ink-muted hover:text-ink'}`}
              >
                {label}
              </button>
            ))}
          </div>
        }
      />
      <CardBody>
        <div id={id}>{view === 'chart' ? chart : table}</div>
      </CardBody>
    </Card>
  );
}

/**
 * One whole split into up to six parts, at a glance: blocks with a legend.
 * Parts past six are folded into "Other".
 */
export function SegmentedBar({ parts, total, label, formatValue = formatBytes }) {
  const sorted = [...parts].filter((part) => part.value > 0).sort((a, b) => b.value - a.value);
  const shown = sorted.slice(0, 5);
  const rest = sorted.slice(5).reduce((sum, part) => sum + part.value, 0);
  if (rest > 0) shown.push({ key: 'other', label: 'Other', value: rest });
  const whole = total ?? shown.reduce((sum, part) => sum + part.value, 0);

  return (
    <div>
      <div className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full bg-surface-sunken" role="img" aria-label={label}>
        {shown.map((part, index) => (
          <div
            key={part.key}
            className="h-full first:rounded-l-full last:rounded-r-full"
            style={{ width: `${whole ? Math.max(1, (part.value / whole) * 100) : 0}%`, background: `var(--viz-${(index % 8) + 1})` }}
          />
        ))}
      </div>
      <ul className="mt-3 grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
        {shown.map((part, index) => (
          <li key={part.key} className="flex items-center gap-2">
            <span className="size-2.5 shrink-0 rounded-sm" style={{ background: `var(--viz-${(index % 8) + 1})` }} aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate text-ink">{part.label}</span>
            <span className="tabular-nums text-ink-muted">{formatValue(part.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The plain-words names of storage categories (design §4). */
export const CATEGORY_LABELS = {
  TRAINING_FILE: 'Files you uploaded',
  LEARNED_TEXT: 'Learned text',
  VECTORS: 'Search index',
  PARSED_COPY: 'Extracted text copies',
  BOT_MEDIA: 'Bot pictures and media',
  BOT_FLOW: 'Bot flows',
  CALL_RECORDING: 'Call recordings',
  REPORT: 'Reports',
  BRANDING: 'Branding',
  CONVERSATIONS: 'Conversations',
};
