import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PhoneCall } from 'lucide-react';

import { CallDialog } from '@/components/calling/CallDialog.jsx';
import { CallsTable, Checkbox, NoAgentYet, TextArea } from '@/components/calling/parts.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card } from '@/components/ui/Card.jsx';
import { Dialog } from '@/components/ui/Dialog.jsx';
import { useToast } from '@/components/ui/feedback.jsx';
import { Field, FormError } from '@/components/ui/Field.jsx';
import { PageHeader } from '@/components/ui/PageHeader.jsx';
import { Select } from '@/components/ui/Select.jsx';
import { CALL_STATUS, OUTCOMES, fieldError, options } from '@/lib/calling.js';
import { useCallOne, useCallingAgent, useCalls, useCampaigns } from '@/lib/api/calling.js';
import { parseDetails } from '@/lib/calling-contacts.js';
import { useCan } from '@/lib/permissions.js';

const PAGE = 50;
const ANY = { value: '', label: 'Any' };
const KINDS = [
  { value: '', label: 'Real calls' },
  { value: 'OUTBOUND', label: 'We called' },
  { value: 'INBOUND', label: 'They called' },
  { value: 'TEST', label: 'Test calls' },
];
const FILTERS = ['q', 'status', 'outcome', 'converted', 'campaignId', 'direction'];

/** Every call the agent made or took. Filters and the open call live in the URL. */
export function CallsPage() {
  const can = useCan();
  const agent = useCallingAgent();
  const campaigns = useCampaigns();
  const [params, setParams] = useSearchParams();
  const [adding, setAdding] = useState(false);

  const read = (key) => params.get(key) ?? '';
  const filters = Object.fromEntries(FILTERS.filter(read).map((key) => [key, read(key)]));
  const page = Math.max(0, Number(read('page')) || 0);
  const calls = useCalls({ ...filters, limit: PAGE, offset: page * PAGE });
  const total = calls.data?.total ?? 0;

  const set = (changes) =>
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        return next;
      },
      { replace: true },
    );
  const bind = (key) => ({ value: read(key), onChange: (event) => set({ [key]: event.target.value, page: '' }) });

  return (
    <div className="space-y-6">
      <PageHeader
        className="mb-0"
        title="Calls"
        description="Who was called, what they said and what came of it. The AI marks each call; your own mark replaces it."
        actions={
          can('calling:operate') && agent.data?.agent ? (
            <Button onClick={() => setAdding(true)}>
              <PhoneCall className="size-4" aria-hidden="true" />
              Call somebody
            </Button>
          ) : null
        }
      />

      {agent.data && !agent.data.agent ? (
        <NoAgentYet />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <Field label="Search" placeholder="Name or number" maxLength={80} {...bind('q')} />
            <Select label="Call" options={[ANY, ...options(CALL_STATUS)]} {...bind('status')} />
            <Select label="Result" options={[ANY, ...options(OUTCOMES)]} {...bind('outcome')} />
            <Select
              label="Converted"
              options={[ANY, { value: 'true', label: 'Yes' }, { value: 'false', label: 'No' }]}
              {...bind('converted')}
            />
            <Select
              label="Campaign"
              options={[ANY, ...(campaigns.data ?? []).map((row) => ({ value: row.id, label: row.name }))]}
              {...bind('campaignId')}
            />
            <Select label="Kind" options={KINDS} {...bind('direction')} />
          </div>

          <Card>
            <CallsTable
              calls={calls.data?.calls}
              caption="Calls"
              loading={calls.isPending}
              error={calls.data ? null : calls.error}
              onRetry={calls.refetch}
              empty={
                Object.keys(filters).length > 0
                  ? { title: 'No calls match', description: 'Try fewer filters.' }
                  : { title: 'No calls yet', description: 'Start a campaign, or call one person.' }
              }
            />
          </Card>
          {total > PAGE ? <Pager page={page} total={total} onPage={(next) => set({ page: String(next || '') })} /> : null}
        </>
      )}

      {read('call') ? <CallDialog id={read('call')} onClose={() => set({ call: '' })} /> : null}
      {adding ? <CallSomebody onClose={() => setAdding(false)} /> : null}
    </div>
  );
}

function Pager({ page, total, onPage }) {
  const last = Math.min(total, (page + 1) * PAGE);
  return (
    <div className="flex items-center justify-between text-sm text-ink-muted">
      <span>
        {page * PAGE + 1}–{last} of {total}
      </span>
      <div className="flex gap-2">
        <Button size="sm" variant="secondary" disabled={page === 0} onClick={() => onPage(page - 1)}>
          Newer
        </Button>
        <Button size="sm" variant="secondary" disabled={last >= total} onClick={() => onPage(page + 1)}>
          Older
        </Button>
      </div>
    </div>
  );
}

function CallSomebody({ onClose }) {
  const call = useCallOne();
  const toast = useToast();
  const [draft, setDraft] = useState({ phone: '', name: '', details: '', at: '', consent: false });
  const bind = (key) => ({
    value: draft[key],
    onChange: (event) => setDraft({ ...draft, [key]: event.target.value }),
  });

  async function submit(event) {
    event.preventDefault();
    try {
      await call.mutateAsync({
        phone: draft.phone,
        ...(draft.name.trim() ? { name: draft.name } : {}),
        context: parseDetails(draft.details),
        ...(draft.at ? { scheduledAt: new Date(draft.at).toISOString() } : {}),
        consent: draft.consent,
      });
      toast.success(draft.at ? 'Call scheduled' : 'Added. It rings as soon as a line is free, in calling hours.');
      onClose();
    } catch {
      /* shown in the form */
    }
  }

  return (
    <Dialog open onClose={onClose} title="Call somebody" description="One call, outside any campaign.">
      <form onSubmit={submit} className="space-y-4 pb-5">
        <Field
          label="Phone number"
          type="tel"
          required
          placeholder="98765 43210"
          hint="Outside India, include the country code."
          error={fieldError(call.error, 'phone')}
          {...bind('phone')}
        />
        <Field label="Name" maxLength={80} {...bind('name')} />
        <TextArea
          label="What the agent should know about them"
          rows={3}
          placeholder={'enquiry: Goa package\nbudget: 40,000'}
          hint="One per line, as name: value."
          {...bind('details')}
        />
        <Field label="When (blank for now)" type="datetime-local" {...bind('at')} />
        <Checkbox
          label="This person agreed to be called by us"
          checked={draft.consent}
          onChange={(event) => setDraft({ ...draft, consent: event.target.checked })}
        />
        <FormError>{call.error?.message}</FormError>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={!draft.consent || !draft.phone.trim() || call.isPending}>
            {call.isPending ? 'Calling…' : 'Call'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
