import { useEffect, useState } from 'react';
import { PhoneOff, Play } from 'lucide-react';

import { Button } from '@/components/ui/Button.jsx';
import { Dialog } from '@/components/ui/Dialog.jsx';
import { useConfirm, useToast } from '@/components/ui/feedback.jsx';
import { FormError } from '@/components/ui/Field.jsx';
import { Select } from '@/components/ui/Select.jsx';
import { ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import { LIVE, OUTCOMES, options, talkTime } from '@/lib/calling.js';
import { fetchRecording, useAddDoNotCall, useCall, useCancelCall, useMarkCall } from '@/lib/api/calling.js';
import { formatDateTime, formatEnum } from '@/lib/format.js';
import { useCan } from '@/lib/permissions.js';
import { CallStatus, Checkbox, Outcome, TextArea } from './parts.jsx';

/** One call: what was said, what came of it, and a person's own verdict. */
export function CallDialog({ id, onClose }) {
  const call = useCall(id);
  const title = call.data ? `Call with ${call.data.contactName ?? call.data.phone ?? 'a tester'}` : 'Call';
  return (
    <Dialog open={Boolean(id)} onClose={onClose} title={title} size="lg" side="right">
      {call.isPending ? <SkeletonRows rows={5} /> : null}
      {call.error && !call.data ? <ErrorState error={call.error} onRetry={call.refetch} /> : null}
      {call.data ? <CallDetails key={id} call={call.data} /> : null}
    </Dialog>
  );
}

const END_REASONS = {
  agent_finished: 'The agent finished the call',
  transferred: 'Put through to your team',
  hung_up_by_team: 'Your team hung up',
  left_message: 'Left a voicemail message',
  machine: 'An answering machine picked up',
  do_not_call: 'On the do-not-call list',
  country_not_allowed: 'Calls to this country are not switched on',
  cancelled: 'Taken off by your team',
};

function CallDetails({ call }) {
  const can = useCan();
  const confirm = useConfirm();
  const toast = useToast();
  const cancel = useCancelCall();
  const block = useAddDoNotCall();
  const live = LIVE.includes(call.status);
  const waiting = call.status === 'QUEUED';
  const mayAct = can('calling:operate');
  const real = call.direction !== 'TEST';

  async function run(question, action, done) {
    if (!(await confirm({ destructive: true, ...question }))) return;
    try {
      await action();
      toast.success(done);
    } catch (error) {
      toast.error(error.message, { error });
    }
  }
  const stop = () =>
    run(
      live
        ? { title: 'Hang up this call?', description: 'The person is cut off now.', confirmLabel: 'Hang up' }
        : { title: 'Take this person off?', description: 'They will not be called.', confirmLabel: 'Take off' },
      () => cancel.mutateAsync(call.id),
      live ? 'Hanging up' : 'Taken off the list',
    );
  const neverAgain = () =>
    run(
      {
        title: `Never call ${call.phone} again?`,
        description: 'It goes on the do-not-call list, and off anything waiting.',
        confirmLabel: 'Never call again',
      },
      () => block.mutateAsync({ phone: call.phone, reason: 'Added from a call' }),
      'On the do-not-call list',
    );

  const timings = {
    Number: call.phone,
    Campaign: call.campaign?.name,
    Due: waiting && formatDateTime(call.scheduledAt),
    Started: call.startedAt && formatDateTime(call.startedAt),
    'Picked up': call.answeredAt && formatDateTime(call.answeredAt),
    Ended: call.endedAt && formatDateTime(call.endedAt),
    Length: call.durationSeconds && talkTime(call.durationSeconds),
    'Minutes used': call.billedMinutes,
    Try: call.attempt > 1 && call.attempt,
    'How it ended': END_REASONS[call.endReason],
    Mood: call.sentiment && formatEnum(call.sentiment),
    'Call back': call.callbackNote,
    'AI tokens': call.tokensIn + call.tokensOut,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <CallStatus value={call.status} />
        {call.outcome ? <Outcome call={call} /> : null}
        {mayAct && real && (live || waiting) ? (
          <Button size="sm" variant="danger" onClick={stop} disabled={cancel.isPending}>
            <PhoneOff className="size-4" aria-hidden="true" />
            {live ? 'Hang up' : 'Take off'}
          </Button>
        ) : null}
        {mayAct && real && call.phone ? (
          <Button size="sm" variant="ghost" onClick={neverAgain}>
            Never call again
          </Button>
        ) : null}
      </div>

      <FormError>{call.error}</FormError>
      {call.summary ? <p className="text-sm text-ink">{call.summary}</p> : null}
      <Pairs title="Learned on the call" values={call.collected} />
      <Pairs title="What the agent was told" values={call.context} />
      {call.recordingSid ? <Recording id={call.id} /> : null}
      <Transcript turns={call.transcript} />
      <Pairs title="Timings" values={timings} />
      {mayAct && !live && !waiting ? <Verdict call={call} /> : null}
    </div>
  );
}

function Pairs({ title, values }) {
  const entries = Object.entries(values ?? {}).filter(([, value]) => value);
  if (entries.length === 0) return null;
  return (
    <section>
      <h3 className="text-sm font-semibold text-ink">{title}</h3>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
        {entries.map(([key, value]) => (
          <div key={key} className="contents">
            <dt className="text-ink-muted">{key.replace(/_/g, ' ')}</dt>
            <dd className="text-ink">{String(value)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** Who said what, in order. */
export function Transcript({ turns = [] }) {
  if (turns.length === 0) return null;
  return (
    <section>
      <h3 className="text-sm font-semibold text-ink">Conversation</h3>
      <ol className="mt-2 space-y-2">
        {turns.map((turn, index) => (
          <li
            key={`${turn.at}-${index}`}
            className={`max-w-[85%] rounded-xl px-3 py-2 text-sm text-ink ${
              turn.role === 'agent' ? 'bg-brand-50' : 'ml-auto bg-surface-sunken'
            }`}
          >
            <span className="block text-xs text-ink-muted">{turn.role === 'agent' ? 'Agent' : 'Person'}</span>
            {turn.text}
          </li>
        ))}
      </ol>
    </section>
  );
}

function Recording({ id }) {
  const [url, setUrl] = useState(null);
  const [state, setState] = useState({ loading: false, error: null });
  // An object URL holds the audio in memory until it is let go.
  useEffect(() => () => url && URL.revokeObjectURL(url), [url]);

  async function load() {
    setState({ loading: true, error: null });
    try {
      setUrl(URL.createObjectURL(await fetchRecording(id)));
      setState({ loading: false, error: null });
    } catch (error) {
      setState({ loading: false, error: error.message });
    }
  }

  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold text-ink">Recording</h3>
      {url ? (
        // The conversation on this panel is its caption: the same words, in order.
        <audio controls src={url} className="w-full" aria-label="Call recording" />
      ) : (
        <Button size="sm" variant="secondary" onClick={load} disabled={state.loading}>
          <Play className="size-4" aria-hidden="true" />
          {state.loading ? 'Fetching…' : 'Play recording'}
        </Button>
      )}
      <FormError>{state.error}</FormError>
    </section>
  );
}

/** The AI marks every call; a person's mark replaces it and is never overwritten. */
function Verdict({ call }) {
  const mark = useMarkCall(call.id);
  const toast = useToast();
  const saved = { outcome: call.outcome ?? '', converted: call.converted === true, notes: call.notes ?? '' };
  const [draft, setDraft] = useState(saved);
  const judged = draft.outcome !== saved.outcome || draft.converted !== saved.converted;
  const dirty = judged || draft.notes !== saved.notes;

  async function save(event) {
    event.preventDefault();
    try {
      await mark.mutateAsync({
        ...(judged && draft.outcome ? { outcome: draft.outcome } : {}),
        ...(judged ? { converted: draft.converted } : {}),
        notes: draft.notes,
      });
      toast.success('Saved');
    } catch {
      /* shown below the form */
    }
  }

  return (
    <form onSubmit={save} className="space-y-4 border-t border-line pt-5">
      <h3 className="text-sm font-semibold text-ink">Your verdict</h3>
      <Select
        label="Result"
        value={draft.outcome}
        onChange={(event) =>
          setDraft({ ...draft, outcome: event.target.value, converted: event.target.value === 'CONVERTED' })
        }
        options={[{ value: '', label: 'Not marked' }, ...options(OUTCOMES)]}
      />
      <Checkbox
        label="This call converted"
        checked={draft.converted}
        onChange={(event) => setDraft({ ...draft, converted: event.target.checked })}
      />
      <TextArea
        label="Notes"
        rows={3}
        maxLength={2000}
        value={draft.notes}
        onChange={(event) => setDraft({ ...draft, notes: event.target.value })}
      />
      <FormError>{mark.error?.message}</FormError>
      <Button type="submit" size="sm" disabled={!dirty || mark.isPending}>
        {mark.isPending ? 'Saving…' : 'Save'}
      </Button>
    </form>
  );
}
