import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '@/components/ui/Card.jsx';
import { Field, FormError } from '@/components/ui/Field.jsx';
import { PageHeader } from '@/components/ui/PageHeader.jsx';
import { Select } from '@/components/ui/Select.jsx';
import { useToast } from '@/components/ui/feedback.jsx';
import { ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import { formatUsed } from '@/components/usage/UsageBits.jsx';
import { useCancelRequest, useEntitlements, useQuotaRequests, useRequestMore } from '@/lib/api/usage.js';
import { formatDate } from '@/lib/format.js';
import { useCan } from '@/lib/permissions.js';

/**
 * Limit requests (Phase 48.16): ask for more of one limit without changing
 * plan, and see what support decided.
 */
const STATUS = { PENDING: 'warning', APPROVED: 'success', REJECTED: 'danger', CANCELLED: 'neutral' };
const STATUS_WORDS = { PENDING: 'Waiting', APPROVED: 'Approved', REJECTED: 'Declined', CANCELLED: 'Cancelled' };
const MB = 1024 ** 2;

export function RequestsPage() {
  const [params] = useSearchParams();
  const entitlements = useEntitlements();
  const requests = useQuotaRequests();
  const ask = useRequestMore();
  const cancel = useCancelRequest();
  const toast = useToast();
  const mayAsk = useCan()('billing:manage');
  const [form, setForm] = useState({ key: params.get('key') ?? '', value: '', reason: '' });

  if (entitlements.isPending || requests.isPending) return <SkeletonRows rows={6} />;
  if (entitlements.isError) return <ErrorState error={entitlements.error} onRetry={() => entitlements.refetch()} />;
  if (requests.isError) return <ErrorState error={requests.error} onRetry={() => requests.refetch()} />;

  const askable = entitlements.data.limits.filter((limit) => !limit.unlimited && (limit.kind === 'level' || limit.kind === 'period'));
  const key = form.key || askable[0]?.key;
  const chosen = askable.find((limit) => limit.key === key);
  const bytes = chosen?.unit === 'bytes';

  async function submit(event) {
    event.preventDefault();
    try {
      await ask.mutateAsync({ key, requestedValue: Math.round(Number(form.value) * (bytes ? 1024 * MB : 1)), reason: form.reason });
      toast.success('Request sent. Support will answer here and in your notifications.');
      setForm({ key, value: '', reason: '' });
    } catch {
      // shown below
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Limit requests" description="Need more of one thing without changing plan? Ask here; support answers within a working day." />

      {mayAsk ? (
        <Card>
          <CardHeader title="Ask for more" />
          <CardBody>
            <form onSubmit={submit} className="grid gap-4 md:grid-cols-2">
              <Select label="Limit" value={key ?? ''} onChange={(event) => setForm({ ...form, key: event.target.value })} options={askable.map((limit) => ({ value: limit.key, label: limit.label }))} />
              <div className="text-sm text-ink-muted md:self-end md:pb-2">
                {chosen ? `You have ${formatUsed(chosen.value, chosen.unit)} on your plan and use ${formatUsed(chosen.used ?? 0, chosen.unit)}.` : null}
              </div>
              <Field label={bytes ? 'How much you need (GB)' : 'How much you need'} type="number" min="1" value={form.value} onChange={(event) => setForm({ ...form, value: event.target.value })} required />
              <Field label="What it is for" value={form.reason} onChange={(event) => setForm({ ...form, reason: event.target.value })} hint="A sentence or two helps support say yes quickly." required />
              {ask.isError ? (
                <div className="md:col-span-2">
                  <FormError>{ask.error.message}</FormError>
                </div>
              ) : null}
              <div className="md:col-span-2">
                <Button type="submit" disabled={ask.isPending || !form.value || form.reason.trim().length < 10}>
                  {ask.isPending ? 'Sending…' : 'Send request'}
                </Button>
              </div>
            </form>
          </CardBody>
        </Card>
      ) : null}

      <Card>
        <CardHeader title="Your requests" />
        <CardBody className="p-0">
          {requests.data.length ? (
            <ul className="divide-y divide-line">
              {requests.data.map((request) => (
                <li key={request.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium text-ink">
                      {request.limitLabel}: {formatUsed(request.currentValue, request.unit)} → {formatUsed(request.requestedValue, request.unit)}
                    </p>
                    <p className="text-xs text-ink-muted">
                      Asked {formatDate(request.createdAt)}
                      {request.status === 'APPROVED' && request.grantedValue !== null ? ` · granted ${formatUsed(request.grantedValue, request.unit)}` : ''}
                      {request.expiresAt ? ` until ${formatDate(request.expiresAt)}` : ''}
                    </p>
                    {request.decisionNote ? <p className="mt-1 text-ink">Support: {request.decisionNote}</p> : null}
                  </div>
                  <span className="flex items-center gap-2">
                    <Badge tone={STATUS[request.status]}>{STATUS_WORDS[request.status]}</Badge>
                    {request.status === 'PENDING' && mayAsk ? (
                      <Button size="sm" variant="ghost" onClick={() => cancel.mutate(request.id)}>
                        Cancel
                      </Button>
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-5 py-4 text-sm text-ink-muted">No requests yet.</p>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
