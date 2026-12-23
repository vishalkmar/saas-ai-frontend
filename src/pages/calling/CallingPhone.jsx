import { useState } from 'react';
import { Copy } from 'lucide-react';

import { Checklist, NoAgentYet } from '@/components/calling/parts.jsx';
import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '@/components/ui/Card.jsx';
import { DataTable } from '@/components/ui/DataTable.jsx';
import { useConfirm, useToast } from '@/components/ui/feedback.jsx';
import { Field, FormError } from '@/components/ui/Field.jsx';
import { PageHeader } from '@/components/ui/PageHeader.jsx';
import { ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import { fieldError } from '@/lib/calling.js';
import {
  useAddDoNotCall,
  useCallingAgent,
  useConnectPhone,
  useDisconnectPhone,
  useDoNotCall,
  useGivenNumber,
  useRemoveDoNotCall,
  useRequestApproval,
} from '@/lib/api/calling.js';
import { formatDateTime } from '@/lib/format.js';
import { useCan } from '@/lib/permissions.js';

/** Everything between a tested agent and a phone that really rings. */
export function CallingPhone() {
  const { data, isPending, error, refetch } = useCallingAgent();
  const agent = data?.agent;
  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader
        className="mb-0"
        title="Phone & Go Live"
        description="The number the agent calls from, our approval, and who it must never call."
      />
      {isPending ? <SkeletonRows rows={5} /> : null}
      {error && !data ? <ErrorState error={error} onRetry={refetch} /> : null}
      {data && !agent ? <NoAgentYet /> : null}
      {agent ? (
        <>
          <GoLive agent={agent} readiness={data.readiness} />
          <PhoneLine agent={agent} incoming={data.incoming} />
          <NeverCall />
        </>
      ) : null}
    </div>
  );
}

/** Do it, and say how it went. */
function useAction() {
  const toast = useToast();
  return async (action, done) => {
    try {
      await action();
      toast.success(done);
    } catch (error) {
      toast.error(error.message, { error });
    }
  };
}

function GoLive({ agent, readiness }) {
  const can = useCan();
  const run = useAction();
  const request = useRequestApproval();
  return (
    <Card>
      <CardHeader
        title="Checklist"
        action={
          <Badge tone={readiness.canCall ? 'success' : 'neutral'}>
            {readiness.canCall ? 'Ready to call' : 'Not ready yet'}
          </Badge>
        }
      />
      <CardBody className="space-y-4">
        <Checklist readiness={readiness} />
        {agent.approval === 'NONE' && can('calling:manage') ? (
          <Button onClick={() => run(() => request.mutateAsync(), 'Request sent to our team')} disabled={request.isPending}>
            Ask for real calls
          </Button>
        ) : null}
        <p className="text-sm text-ink-muted">
          Calling in India? The telecom regulator, TRAI, sets rules for business calls: promotional calls from a
          140-series number, service calls from a 1600-series number, and consent from the people you call.
          Arrange these with your phone provider before you start.
        </p>
      </CardBody>
    </Card>
  );
}

function PhoneLine({ agent, incoming }) {
  const can = useCan();
  const confirm = useConfirm();
  const run = useAction();
  const disconnect = useDisconnectPhone();
  const given = useGivenNumber();
  const manage = can('calling:manage');
  const own = agent.phoneMode === 'OWN';
  const connected = agent.phoneMode !== 'NONE';

  async function leave() {
    const ok = await confirm({
      title: 'Disconnect this number?',
      description: 'No more calls can be made or answered until you connect one again.',
      confirmLabel: 'Disconnect',
      destructive: true,
    });
    if (ok) await run(() => disconnect.mutateAsync(), 'Disconnected');
  }

  return (
    <Card>
      <CardHeader
        title="Phone number"
        description={connected ? undefined : 'Connect your own Twilio account. Twilio bills you for the calls.'}
        action={
          connected && manage ? (
            <Button size="sm" variant="secondary" onClick={leave}>
              Disconnect
            </Button>
          ) : null
        }
      />
      <CardBody className="space-y-5">
        {connected ? (
          <p className="text-sm text-ink">
            Calling from <strong>{own ? agent.fromNumber : agent.platformNumber}</strong>{' '}
            {own ? `(your Twilio account ${agent.accountSid})` : '(a number from us)'}
          </p>
        ) : null}
        {agent.platformNumber && agent.phoneMode !== 'PLATFORM' && manage ? (
          <div className="flex flex-wrap items-center gap-3 rounded-lg bg-surface-sunken p-3 text-sm text-ink">
            We have set aside {agent.platformNumber} for you.
            <Button size="sm" onClick={() => run(() => given.mutateAsync(), 'Number connected')} disabled={given.isPending}>
              Use this number
            </Button>
          </div>
        ) : null}
        {!connected && manage ? <ConnectTwilio /> : null}
        {!connected && !manage ? <p className="text-sm text-ink-muted">An Owner can connect a number.</p> : null}
        {own && incoming ? (
          <div className="space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-ink">Let people call it back</h3>
              <p className="text-sm text-ink-muted">
                In Twilio, open this number’s Voice settings and paste these two, both as HTTP POST.
              </p>
            </div>
            <Address label="A call comes in" value={incoming.voiceUrl} />
            <Address label="Call status changes" value={incoming.statusUrl} />
          </div>
        ) : null}
      </CardBody>
    </Card>
  );
}

function Address({ label, value }) {
  const run = useAction();
  return (
    <div>
      <p className="text-xs text-ink-muted">{label}</p>
      <div className="mt-1 flex items-center gap-2">
        <code className="min-w-0 flex-1 break-all rounded-lg bg-surface-sunken px-3 py-2 text-xs text-ink">{value}</code>
        <Button
          size="sm"
          variant="secondary"
          aria-label={`Copy: ${label}`}
          onClick={() => run(() => navigator.clipboard.writeText(value), 'Copied')}
        >
          <Copy className="size-4" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}

function ConnectTwilio() {
  const connect = useConnectPhone();
  const toast = useToast();
  const [draft, setDraft] = useState({ accountSid: '', authToken: '', fromNumber: '' });
  const bind = (key) => ({
    value: draft[key],
    onChange: (event) => setDraft({ ...draft, [key]: event.target.value }),
    error: fieldError(connect.error, key),
  });
  async function submit(event) {
    event.preventDefault();
    try {
      const { trial } = await connect.mutateAsync(draft);
      toast.success('Number connected', {
        description: trial ? 'This is a trial account: it can only call numbers you verified in Twilio.' : undefined,
      });
    } catch {
      /* shown below */
    }
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Account SID" required autoComplete="off" placeholder="AC…" {...bind('accountSid')} />
        <Field
          label="Auth Token"
          type="password"
          required
          autoComplete="new-password"
          hint="Kept encrypted, and never shown again."
          {...bind('authToken')}
        />
        <Field
          label="Number to call from"
          type="tel"
          required
          placeholder="+91…"
          hint="A number of that account, or one verified in it."
          {...bind('fromNumber')}
        />
      </div>
      <FormError>{connect.error?.message}</FormError>
      <Button type="submit" disabled={connect.isPending}>
        {connect.isPending ? 'Checking with Twilio…' : 'Check and connect'}
      </Button>
    </form>
  );
}

function NeverCall() {
  const can = useCan();
  const toast = useToast();
  const run = useAction();
  const list = useDoNotCall();
  const add = useAddDoNotCall();
  const remove = useRemoveDoNotCall();
  const [phone, setPhone] = useState('');

  async function submit(event) {
    event.preventDefault();
    try {
      await add.mutateAsync({ phone });
      setPhone('');
      toast.success('Added');
    } catch {
      /* shown below */
    }
  }

  const columns = [
    { key: 'phone', header: 'Number' },
    { key: 'reason', header: 'Why', render: (row) => row.reason ?? '—' },
    { key: 'added', header: 'Added', render: (row) => formatDateTime(row.createdAt) },
  ];
  if (can('calling:manage')) {
    columns.push({
      key: 'remove',
      header: <span className="sr-only">Remove</span>,
      align: 'right',
      render: (row) => (
        <Button size="sm" variant="ghost" onClick={() => run(() => remove.mutateAsync(row.id), 'Removed from the list')}>
          Remove<span className="sr-only"> {row.phone}</span>
        </Button>
      ),
    });
  }

  return (
    <Card>
      <CardHeader
        title="Do not call"
        description="Anybody who asks on a call not to be called again is added here automatically."
      />
      {can('calling:operate') ? (
        <CardBody className="space-y-3">
          <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
            <Field
              label="Add a number"
              type="tel"
              className="min-w-0 flex-1"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
            />
            <Button type="submit" variant="secondary" disabled={!phone.trim() || add.isPending}>
              Add
            </Button>
          </form>
          <FormError>{add.error?.message}</FormError>
        </CardBody>
      ) : null}
      <DataTable
        caption="Numbers never to call"
        columns={columns}
        rows={list.data}
        rowKey={(row) => row.id}
        loading={list.isPending}
        error={list.error}
        onRetry={list.refetch}
        empty={{ title: 'Nobody on the list' }}
      />
    </Card>
  );
}
