import { useState } from 'react';
import { Mic, Pause, Play } from 'lucide-react';

import { CallsTable, Checklist, NoAgentYet } from '@/components/calling/parts.jsx';
import { BarBreakdown, ColumnChart, LineChart } from '@/components/charts/Chart.jsx';
import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader, StatTile } from '@/components/ui/Card.jsx';
import { useToast } from '@/components/ui/feedback.jsx';
import { PageHeader } from '@/components/ui/PageHeader.jsx';
import { Select } from '@/components/ui/Select.jsx';
import { ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import { OUTCOMES, talkTime } from '@/lib/calling.js';
import { useCallingDashboard, useUpdateCallingAgent } from '@/lib/api/calling.js';
import { formatEnum, money } from '@/lib/format.js';
import { useCan } from '@/lib/permissions.js';

const PERIODS = [7, 30, 90].map((value) => ({ value, label: `Last ${value} days` }));

/** The calling agent at a glance: is it ready, what is it doing, what came of it. */
export function CallingDashboard() {
  const [days, setDays] = useState(30);
  const { data, isPending, error, refetch } = useCallingDashboard(days);
  const agent = data?.agent;

  return (
    <div className="space-y-6">
      <PageHeader
        className="mb-0"
        title="Calling Agent"
        description={
          agent
            ? `${agent.name} calls for ${agent.companyName} in ${agent.languageLabel} (${agent.accent}).`
            : 'An AI that phones people for you, talks with them, and tells you what came of it.'
        }
        meta={agent ? <Badge tone={agent.status === 'ACTIVE' ? 'success' : 'neutral'}>{formatEnum(agent.status)}</Badge> : null}
        actions={
          agent ? (
            <>
              <Select
                label="Period"
                hideLabel
                value={days}
                onChange={(event) => setDays(Number(event.target.value))}
                options={PERIODS}
              />
              <PowerButton agent={agent} />
            </>
          ) : null
        }
      />
      {isPending ? <SkeletonRows rows={6} /> : null}
      {error && !data ? <ErrorState error={error} onRetry={refetch} /> : null}
      {data && !agent ? <NoAgentYet /> : null}
      {agent ? <Figures data={data} /> : null}
    </div>
  );
}

/** On, and it may dial; paused, and everybody waiting stays waiting. */
function PowerButton({ agent }) {
  const can = useCan();
  const toast = useToast();
  const update = useUpdateCallingAgent();
  if (!can('calling:manage')) return null;
  const on = agent.status === 'ACTIVE';
  const Icon = on ? Pause : Play;
  const flip = async () => {
    try {
      await update.mutateAsync({ status: on ? 'PAUSED' : 'ACTIVE' });
      toast.success(on ? 'Paused. No new calls will be made.' : 'Switched on');
    } catch (error) {
      toast.error(error.message, { error });
    }
  };
  return (
    <Button variant={on ? 'secondary' : 'primary'} onClick={flip} disabled={update.isPending}>
      <Icon className="size-4" aria-hidden="true" />
      {on ? 'Pause' : 'Switch on'}
    </Button>
  );
}

function Figures({ data }) {
  const { totals, readiness } = data;
  return (
    <>
      <Notices data={data} />
      <Tiles totals={totals} minutes={readiness.minutes} />
      {data.live.length > 0 ? (
        <Card>
          <CardHeader title="On the line now" />
          <CallsTable calls={data.live} caption="Calls happening now" showCampaign={false} />
        </Card>
      ) : null}
      <Charts data={data} />
      <Card>
        <CardHeader
          title="Latest calls"
          action={
            <Button size="sm" variant="secondary" to="/app/calling/calls">
              All calls
            </Button>
          }
        />
        <CallsTable
          calls={data.recent}
          caption="Latest calls"
          empty={{ title: 'No calls yet', description: 'Create a campaign, or call one person from the Calls screen.' }}
        />
      </Card>
    </>
  );
}

function Notices({ data }) {
  const { readiness, totals, trainedSources } = data;
  return (
    <>
      {readiness.canCall ? null : (
        <Card>
          <CardHeader
            title="Before it can phone people"
            description="Test calls in your browser already work. Real calls need every step."
          />
          <CardBody className="space-y-5">
            <Checklist readiness={readiness} />
            <div className="flex gap-2">
              <Button size="sm" to="/app/calling/phone">
                Go live
              </Button>
              <Button size="sm" variant="secondary" to="/app/calling/test">
                <Mic className="size-4" aria-hidden="true" />
                Test call
              </Button>
            </div>
          </CardBody>
        </Card>
      )}
      {readiness.canCall && !readiness.withinHours && totals.waiting > 0 ? (
        <p className="rounded-lg border border-line bg-surface-sunken p-3 text-sm text-ink">
          Outside calling hours. The {totals.waiting} waiting will be called when they open.
        </p>
      ) : null}
      {trainedSources === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface-sunken p-3 text-sm text-ink">
          The agent has read no documents yet, so it only knows its instructions.
          <Button size="sm" variant="secondary" to="/app/calling/training">
            Train it
          </Button>
        </div>
      ) : null}
    </>
  );
}

function Tiles({ totals, minutes }) {
  const share = (value, of) => (value === null ? 'None yet' : `${value}% of ${of}`);
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      <StatTile label="Calls made" value={totals.calls} hint={`${totals.live} on the line · ${totals.waiting} waiting`} />
      <StatTile
        label="Answered"
        value={totals.answered}
        hint={`${share(totals.answerRate, 'calls')} · average ${talkTime(totals.averageSeconds)}`}
      />
      <StatTile label="Converted" value={totals.converted} hint={share(totals.conversionRate, 'answered calls')} />
      <StatTile
        label="Minutes this month"
        value={`${minutes.used} / ${minutes.included}`}
        hint={
          minutes.pricePerExtraMinor > 0
            ? `Then ${money(minutes.pricePerExtraMinor, minutes.currency, { precise: true })} a minute`
            : 'Calls stop when they are used'
        }
      />
    </div>
  );
}

function Charts({ data }) {
  const outcomes = Object.entries(data.outcomes)
    .map(([key, value]) => ({ label: OUTCOMES[key]?.label ?? formatEnum(key), value }))
    .sort((a, b) => b.value - a.value);
  const hours = data.hourly
    .filter((slot) => slot.calls > 0)
    .map((slot) => ({
      label: `${String(slot.hour).padStart(2, '0')}:00`,
      value: Math.round((slot.answered / slot.calls) * 100),
      hint: `${slot.calls} ${slot.calls === 1 ? 'call' : 'calls'}`,
    }));
  const spoken = (rows, unit = '') => rows.map((row) => `${row.label} ${row.value}${unit}`).join(', ') || 'none yet';

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader title="Calls per day" />
        <CardBody>
          <LineChart
            points={data.daily.map((day) => ({ label: day.date, value: day.calls }))}
            formatValue={(value) => `${value} calls`}
            ariaLabel={`${data.totals.calls} calls over the last ${data.days} days`}
          />
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="What came of them" />
        <CardBody>
          <BarBreakdown items={outcomes} formatValue={String} ariaLabel={`Results: ${spoken(outcomes)}`} />
        </CardBody>
      </Card>
      <Card className="lg:col-span-2">
        <CardHeader title="When people pick up" description="Share of calls answered, by the hour they were made." />
        <CardBody>
          <ColumnChart
            items={hours}
            formatValue={(value) => `${value}%`}
            ariaLabel={`Answer rate by hour: ${spoken(hours, '%')}`}
          />
        </CardBody>
      </Card>
    </div>
  );
}
