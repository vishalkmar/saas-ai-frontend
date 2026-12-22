import { useState } from 'react';

import { Checkbox, TextArea } from '@/components/calling/parts.jsx';
import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader, StatTile } from '@/components/ui/Card.jsx';
import { DataTable } from '@/components/ui/DataTable.jsx';
import { Dialog } from '@/components/ui/Dialog.jsx';
import { useToast } from '@/components/ui/feedback.jsx';
import { Field, FormError } from '@/components/ui/Field.jsx';
import { PageHeader } from '@/components/ui/PageHeader.jsx';
import { Select } from '@/components/ui/Select.jsx';
import { ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import { useAdminCalling, useUpdateCallingControls } from '@/lib/api/calling.js';
import { formatEnum, money } from '@/lib/format.js';
import { useCan } from '@/lib/permissions.js';

const precise = (minor, currency = 'INR') => money(minor, currency, { precise: true });
const ourCost = (row) => row.money.aiCostMinor + row.money.lineCostMinor;

const APPROVAL = {
  NONE: { label: 'Not asked', tone: 'neutral' },
  PENDING: { label: 'Waiting', tone: 'warning' },
  APPROVED: { label: 'Approved', tone: 'success' },
  SUSPENDED: { label: 'Suspended', tone: 'danger' },
};

const COLUMNS = [
  {
    key: 'workspace',
    header: 'Workspace',
    sortValue: (row) => row.tenant.name.toLowerCase(),
    render: (row) => (
      <span>
        <span className="block font-medium">{row.tenant.name}</span>
        <span className="block text-xs text-ink-muted">
          {row.agent.name} · {row.agent.language} · {row.agent.number ?? 'no number'}
        </span>
      </span>
    ),
  },
  {
    key: 'approval',
    header: 'Real calls',
    render: ({ controls }) => <Badge tone={APPROVAL[controls.approval].tone}>{APPROVAL[controls.approval].label}</Badge>,
  },
  { key: 'state', header: 'Agent', render: (row) => formatEnum(row.agent.status) },
  {
    key: 'calls',
    header: 'Answered / made',
    align: 'right',
    sortValue: (row) => row.usage.calls,
    render: (row) => `${row.usage.answered} / ${row.usage.calls}`,
  },
  {
    key: 'minutes',
    header: 'Minutes / plan',
    align: 'right',
    sortValue: (row) => row.money.minutesUsed,
    render: (row) => `${row.money.minutesUsed} / ${row.money.includedMinutes}`,
  },
  {
    key: 'tokens',
    header: 'AI tokens',
    align: 'right',
    sortValue: (row) => row.usage.tokens,
    render: (row) => row.usage.tokens.toLocaleString('en-IN'),
  },
  { key: 'cost', header: 'Our cost', align: 'right', sortValue: ourCost, render: (row) => precise(ourCost(row)) },
  {
    key: 'extra',
    header: 'Extra to bill',
    align: 'right',
    sortValue: (row) => row.money.extraRevenueMinor,
    render: (row) => precise(row.money.extraRevenueMinor, row.money.currency),
  },
];

/**
 * Our side of the calling agents: who may ring real phones, how much they use,
 * what it costs us and what they pay. Figures only — never what was said.
 */
export function AdminCallingPage() {
  const { data, isPending, error, refetch } = useAdminCalling();
  const can = useCan();
  const [managing, setManaging] = useState(null);

  const columns = can('calling:manage')
    ? [
        ...COLUMNS,
        {
          key: 'manage',
          header: <span className="sr-only">Manage</span>,
          align: 'right',
          render: (row) => (
            <Button size="sm" variant="secondary" onClick={() => setManaging(row)}>
              Manage<span className="sr-only"> {row.tenant.name}</span>
            </Button>
          ),
        },
      ]
    : COLUMNS;

  return (
    <div className="space-y-6">
      <PageHeader
        className="mb-0"
        title="Calling Agents"
        description="Which workspaces may phone people, what they used this month and what it costs. Conversations stay private to the workspace."
      />
      {isPending ? <SkeletonRows rows={6} /> : null}
      {error && !data ? <ErrorState error={error} onRetry={refetch} /> : null}
      {data ? (
        <>
          <PlatformState platform={data.platform} />
          <Totals totals={data.totals} />
          <Card>
            <DataTable
              caption="Calling agents by workspace"
              columns={columns}
              rows={data.workspaces}
              rowKey={(row) => row.tenant.id}
              empty={{ title: 'No calling agents yet', description: 'A workspace appears here once it creates one.' }}
            />
          </Card>
          <p className="text-sm text-ink-muted">
            Included minutes and the price of an extra minute are set per plan, in Plans &amp; Pricing. “Our cost” is
            the AI, plus the line when the workspace calls on our phone account.
          </p>
        </>
      ) : null}
      {managing ? <Controls row={managing} onClose={() => setManaging(null)} /> : null}
    </div>
  );
}

function Totals({ totals }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      <StatTile
        label="Waiting for approval"
        value={totals.waitingApproval}
        hint={`Calling agents in all: ${totals.workspaces}`}
      />
      <StatTile
        label="Calls this month"
        value={totals.calls}
        hint={`${totals.minutes} minutes · ${totals.live} on the line now`}
      />
      <StatTile label="Our cost this month" value={precise(totals.costMinor)} />
      <StatTile label="Extra minutes to bill" value={precise(totals.extraRevenueMinor)} hint="On top of plan fees" />
    </div>
  );
}

function PlatformState({ platform }) {
  const missing = [
    platform.publicAddress ? null : 'API_PUBLIC_URL is not a public https address, so no real call can be made.',
    platform.schedulerOn
      ? null
      : 'SCHEDULER_ENABLED is off, so scheduled calls and second tries will not be made on their own.',
    platform.accountConnected
      ? null
      : 'No phone account of our own (TELEPHONY_ACCOUNT_SID, TELEPHONY_AUTH_TOKEN), so workspaces must bring their own number.',
  ].filter(Boolean);
  if (missing.length === 0) return null;
  return (
    <Card>
      <CardHeader title="Platform set-up still needed" />
      <CardBody>
        <ul className="list-disc space-y-1 pl-5 text-sm text-ink">
          {missing.map((text) => (
            <li key={text}>{text}</li>
          ))}
        </ul>
      </CardBody>
    </Card>
  );
}

function Controls({ row, onClose }) {
  const { controls, tenant } = row;
  const update = useUpdateCallingControls();
  const toast = useToast();
  const [draft, setDraft] = useState({
    approval: controls.approval,
    approvalNote: controls.approvalNote ?? '',
    platformNumber: controls.platformNumber ?? '',
    maxConcurrent: controls.maxConcurrent,
    dailyCallLimit: controls.dailyCallLimit,
    capped: controls.monthlyMinuteCap !== null,
    monthlyMinuteCap: controls.monthlyMinuteCap ?? 0,
    allowedPrefixes: controls.allowedPrefixes.join(', '),
  });
  const bind = (key) => ({
    value: draft[key],
    onChange: (event) => setDraft({ ...draft, [key]: event.target.value }),
  });
  const suspending = draft.approval === 'SUSPENDED' && controls.approval !== 'SUSPENDED';
  const submitLabel = suspending ? 'Suspend calling' : 'Save';

  async function save(event) {
    event.preventDefault();
    try {
      await update.mutateAsync({
        tenantId: tenant.id,
        // "Not asked" is where a workspace starts, not something we can set.
        ...(draft.approval === 'NONE' ? {} : { approval: draft.approval }),
        approvalNote: draft.approvalNote.trim() || null,
        platformNumber: draft.platformNumber.trim() || null,
        maxConcurrent: draft.maxConcurrent,
        dailyCallLimit: draft.dailyCallLimit,
        monthlyMinuteCap: draft.capped ? draft.monthlyMinuteCap : null,
        allowedPrefixes: draft.allowedPrefixes.split(/[\s,]+/).filter(Boolean),
      });
      toast.success(`${tenant.name} updated`);
      onClose();
    } catch {
      /* shown below */
    }
  }

  return (
    <Dialog open onClose={onClose} title={`Calling: ${tenant.name}`} size="lg">
      <form onSubmit={save} className="space-y-4 pb-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Real calls"
            options={Object.entries(APPROVAL)
              .filter(([value]) => value !== 'NONE' || controls.approval === 'NONE')
              .map(([value, spec]) => ({ value, label: spec.label }))}
            hint={suspending ? 'Hangs up their live calls and pauses their campaigns now.' : undefined}
            {...bind('approval')}
          />
          <Field label="Number from us" type="tel" placeholder="+91…" hint="On our own phone account." {...bind('platformNumber')} />
          <Field label="Calls at the same time" type="number" min="1" max="50" {...bind('maxConcurrent')} />
          <Field label="Calls per day" type="number" min="1" max="10000" {...bind('dailyCallLimit')} />
          <Field label="Countries it may call" hint="Country codes with commas: +91, +971" {...bind('allowedPrefixes')} />
          <div className="space-y-2">
            <Checkbox
              label="Stop at a number of minutes a month"
              checked={draft.capped}
              onChange={(event) => setDraft({ ...draft, capped: event.target.checked })}
            />
            {draft.capped ? <Field label="Minutes a month" type="number" min="0" {...bind('monthlyMinuteCap')} /> : null}
          </div>
        </div>
        <TextArea
          label="Note to the workspace"
          rows={2}
          maxLength={300}
          hint="They see it when calling is suspended."
          {...bind('approvalNote')}
        />
        <FormError>{update.error?.message}</FormError>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant={suspending ? 'danger' : 'primary'} disabled={update.isPending}>
            {update.isPending ? 'Saving…' : submitLabel}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
