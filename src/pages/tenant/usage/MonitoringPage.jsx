import { AlertTriangle, CheckCircle2, HelpCircle, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';

import { LineChart } from '@/components/charts/Chart.jsx';
import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '@/components/ui/Card.jsx';
import { Dialog } from '@/components/ui/Dialog.jsx';
import { Field, FormError } from '@/components/ui/Field.jsx';
import { PageHeader } from '@/components/ui/PageHeader.jsx';
import { Select } from '@/components/ui/Select.jsx';
import { useConfirm, useToast } from '@/components/ui/feedback.jsx';
import { ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import { useAlarmPreview, useAlarms, useDeleteAlarm, useSaveAlarm, useUsageExplorer } from '@/lib/api/usage.js';
import { formatDateTime, money } from '@/lib/format.js';
import { formatCount } from '@/lib/format-usage.js';
import { useCan } from '@/lib/permissions.js';

/**
 * Monitoring (Phase 48.14): the numbers over time, alarms on them, monthly
 * budgets, and what went off when. Alarms are checked every five minutes and
 * tell you once when they go off.
 */
const STATE = {
  ALARM: { label: 'In alarm', icon: AlertTriangle, tone: 'danger' },
  OK: { label: 'OK', icon: CheckCircle2, tone: 'success' },
  INSUFFICIENT_DATA: { label: 'Not known yet', icon: HelpCircle, tone: 'neutral' },
};
const WINDOWS = [
  { value: 'HOUR', label: 'in the last hour' },
  { value: 'DAY', label: 'in the last 24 hours' },
  { value: 'PERIOD', label: 'this month' },
];
const LIMITS = [
  { value: 'storage_bytes', label: 'Storage' },
  { value: 'messages_per_period', label: 'Messages' },
  { value: 'api_calls_per_period', label: 'API calls' },
  { value: 'call_minutes_per_period', label: 'Call minutes' },
  { value: 'embedding_tokens_per_period', label: 'Training volume' },
];
const DEFAULT_METRICS = ['MESSAGES', 'API_CALLS', 'CALL_MINUTES', 'TOKENS_IN'];

function SmallChart({ metric }) {
  const query = useMemo(() => {
    const to = new Date(Math.ceil(Date.now() / 3_600_000) * 3_600_000);
    return { metric, groupBy: 'none', from: new Date(to.getTime() - 30 * 86_400_000).toISOString(), to: to.toISOString() };
  }, [metric]);
  const data = useUsageExplorer(query);
  if (data.isPending) return <SkeletonRows rows={2} />;
  if (data.isError) return <p className="text-sm text-danger">Could not load {metric}.</p>;
  return (
    <div>
      <p className="text-sm font-medium text-ink">{data.data.metric.label}</p>
      <p className="text-xs text-ink-muted">{formatCount(data.data.total)} in 30 days</p>
      <LineChart
        height={110}
        points={data.data.points.map((point) => ({ label: point.bucket.slice(5, 10), value: point.values.all ?? 0 }))}
        formatValue={formatCount}
        ariaLabel={`${data.data.metric.label} per day for 30 days, ${formatCount(data.data.total)} in total`}
      />
    </div>
  );
}

export function MonitoringPage() {
  const alarms = useAlarms();
  const remove = useDeleteAlarm();
  const save = useSaveAlarm();
  const confirm = useConfirm();
  const toast = useToast();
  const mayManage = useCan()('billing:manage');
  const [editing, setEditing] = useState(null);

  if (alarms.isPending) return <SkeletonRows rows={8} />;
  if (alarms.isError) return <ErrorState error={alarms.error} onRetry={() => alarms.refetch()} />;

  const { alarms: list, history, max } = alarms.data;

  const condition = (alarm) => {
    const word = alarm.comparator === 'BELOW' ? 'below' : 'above';
    if (alarm.source === 'limit') return `${alarm.limitLabel} ${word} ${alarm.threshold}% of the plan`;
    if (alarm.source === 'budget') return `Estimated charges this month ${word} ${money(alarm.threshold)}`;
    return `${alarm.metricLabel} ${word} ${formatCount(alarm.threshold)} ${WINDOWS.find((item) => item.value === alarm.window)?.label}`;
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Monitoring"
        description="Your usage over time, alarms when a number crosses a line, and monthly budgets. Checked every five minutes."
      />

      <Card>
        <CardHeader title="Metrics" description="The last 30 days, one chart each, on the same days." />
        <CardBody className="grid gap-6 md:grid-cols-2">
          {DEFAULT_METRICS.map((metric) => (
            <SmallChart key={metric} metric={metric} />
          ))}
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Alarms and budgets"
          description={`${list.length} of ${max}. You are told once when one goes off.`}
          action={
            mayManage && list.length < max ? (
              <Button size="sm" onClick={() => setEditing({ name: '', source: 'metric', metric: 'MESSAGES', window: 'DAY', comparator: 'ABOVE', threshold: '' })}>
                <Plus className="size-4" aria-hidden="true" />
                New alarm
              </Button>
            ) : null
          }
        />
        <CardBody className="p-0">
          <ul className="divide-y divide-line">
            {list.map((alarm) => {
              const state = STATE[alarm.state] ?? STATE.INSUFFICIENT_DATA;
              const Icon = state.icon;
              return (
                <li key={alarm.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                  <Badge tone={state.tone}>
                    <span className="inline-flex items-center gap-1">
                      <Icon className="size-3.5" aria-hidden="true" />
                      {state.label}
                    </span>
                  </Badge>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-ink">
                      {alarm.name}
                      {alarm.enabled ? null : <span className="ml-1.5 text-xs text-ink-subtle">switched off</span>}
                    </p>
                    <p className="text-xs text-ink-muted">
                      {condition(alarm)}
                      {alarm.lastEvaluatedAt ? ` · checked ${formatDateTime(alarm.lastEvaluatedAt)}` : ''}
                    </p>
                  </div>
                  {mayManage ? (
                    <span className="flex gap-1">
                      <Button size="sm" variant="ghost" onClick={() => save.mutate({ id: alarm.id, enabled: !alarm.enabled })}>
                        {alarm.enabled ? 'Switch off' : 'Switch on'}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setEditing({ ...alarm, threshold: alarm.source === 'budget' ? String(alarm.threshold / 100) : String(alarm.threshold) })}>
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={async () => {
                          if (await confirm({ title: `Delete ${alarm.name}?`, description: 'It stops being checked. Its history stays.', confirmLabel: 'Delete', destructive: true })) {
                            remove.mutate(alarm.id, { onSuccess: () => toast.success(`${alarm.name} deleted.`) });
                          }
                        }}
                      >
                        Delete
                      </Button>
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="History" description="When alarms went off and back to normal." />
        <CardBody>
          {history.length ? (
            <ol className="space-y-2 text-sm">
              {history.map((event) => (
                <li key={event.id} className="flex flex-wrap justify-between gap-2">
                  <span className="text-ink">
                    {event.alarmName}: {STATE[event.fromState]?.label ?? event.fromState} → <strong>{STATE[event.toState]?.label ?? event.toState}</strong>
                  </span>
                  <span className="text-xs text-ink-muted">{formatDateTime(event.at)}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-ink-muted">Nothing has gone off yet.</p>
          )}
        </CardBody>
      </Card>

      {editing ? <AlarmDialog alarm={editing} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}

function AlarmDialog({ alarm, onClose }) {
  const [form, setForm] = useState(alarm);
  const save = useSaveAlarm();
  const toast = useToast();
  const set = (patch) => setForm((current) => ({ ...current, ...patch }));
  const threshold = Number(form.threshold);
  const ready = form.threshold !== '' && Number.isFinite(threshold);
  const preview = useAlarmPreview(
    { source: 'metric', metric: form.metric, window: form.window, comparator: form.comparator, threshold: ready ? threshold : 0 },
    form.source === 'metric' && Boolean(form.metric),
  );

  async function submit(event) {
    event.preventDefault();
    try {
      await save.mutateAsync({
        ...(form.id ? { id: form.id } : {}),
        name: form.name,
        source: form.source,
        ...(form.source === 'metric' ? { metric: form.metric, window: form.window } : {}),
        ...(form.source === 'limit' ? { limitKey: form.limitKey ?? 'storage_bytes' } : {}),
        comparator: form.comparator ?? 'ABOVE',
        threshold: form.source === 'budget' ? Math.round(threshold * 100) : threshold,
      });
      toast.success(form.id ? 'Alarm saved.' : 'Alarm created.');
      onClose();
    } catch {
      // shown below
    }
  }

  return (
    <Dialog open onClose={onClose} title={form.id ? 'Edit alarm' : 'New alarm'}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Name" value={form.name} onChange={(event) => set({ name: event.target.value })} required />
        <Select
          label="Watch"
          value={form.source}
          onChange={(event) => set({ source: event.target.value })}
          options={[
            { value: 'metric', label: 'A usage number' },
            { value: 'limit', label: 'How full a limit is' },
            { value: 'budget', label: 'Estimated charges this month (budget)' },
          ]}
        />
        {form.source === 'metric' ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Metric"
              value={form.metric}
              onChange={(event) => set({ metric: event.target.value })}
              options={[
                { value: 'MESSAGES', label: 'Messages' },
                { value: 'API_CALLS', label: 'API calls' },
                { value: 'CALL_MINUTES', label: 'Call minutes' },
                { value: 'TOKENS_IN', label: 'AI input tokens' },
                { value: 'PAGES_CRAWLED', label: 'Web pages read' },
                { value: 'BOT_SESSIONS', label: 'Bot conversations' },
              ]}
            />
            <Select label="Over" value={form.window} onChange={(event) => set({ window: event.target.value })} options={WINDOWS} />
          </div>
        ) : null}
        {form.source === 'limit' ? (
          <Select label="Limit" value={form.limitKey ?? 'storage_bytes'} onChange={(event) => set({ limitKey: event.target.value })} options={LIMITS} />
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <Select
            label="When it goes"
            value={form.comparator ?? 'ABOVE'}
            onChange={(event) => set({ comparator: event.target.value })}
            options={[
              { value: 'ABOVE', label: 'Above' },
              { value: 'BELOW', label: 'Below' },
            ]}
          />
          <Field
            label={form.source === 'limit' ? 'Percent of the limit' : form.source === 'budget' ? 'Budget (₹)' : 'Threshold'}
            type="number"
            min="0"
            value={form.threshold}
            onChange={(event) => set({ threshold: event.target.value })}
            required
          />
        </div>
        {form.source === 'metric' && preview.data?.points?.length ? (
          <div>
            <p className="text-xs text-ink-muted">
              The last 30 days, per day{ready ? `; the threshold is ${formatCount(threshold)} ${WINDOWS.find((item) => item.value === form.window)?.label}` : ''}.
            </p>
            <LineChart
              height={100}
              points={preview.data.points.map((point) => ({ label: point.day.slice(5), value: point.value }))}
              formatValue={formatCount}
              ariaLabel="The metric per day over the last 30 days"
            />
          </div>
        ) : null}
        {save.isError ? <FormError>{save.error.message}</FormError> : null}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={save.isPending || !ready || !form.name?.trim()}>
            {save.isPending ? 'Saving…' : 'Save alarm'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
