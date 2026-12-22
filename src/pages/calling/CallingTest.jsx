import { useEffect, useState } from 'react';
import { Mic, PhoneOff, Send, Volume2, VolumeX } from 'lucide-react';

import { Transcript } from '@/components/calling/CallDialog.jsx';
import { NoAgentYet, Outcome, TextArea } from '@/components/calling/parts.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '@/components/ui/Card.jsx';
import { Field, FormError } from '@/components/ui/Field.jsx';
import { PageHeader } from '@/components/ui/PageHeader.jsx';
import { Select } from '@/components/ui/Select.jsx';
import { ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import { useBrowserSpeech } from '@/hooks/useBrowserSpeech.js';
import { useCallingAgent, useCampaigns, useEndTest, useSayInTest, useStartTest } from '@/lib/api/calling.js';
import { parseDetails } from '@/lib/calling-contacts.js';

/**
 * Talk to the calling agent in the browser: the same mind, script and training
 * as on the phone, with no number, no approval and no call minutes. Only the
 * voice differs — the browser reads and listens here, the phone network there.
 */
export function CallingTest() {
  const agent = useCallingAgent();
  const [call, setCall] = useState(null);
  const [result, setResult] = useState(null);

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader
        className="mb-0"
        title="Test Call"
        description="Pretend to be the person being called. Same agent, script and training as a real call, and it uses no call minutes."
      />
      {agent.isPending ? <SkeletonRows rows={4} /> : null}
      {agent.error && !agent.data ? <ErrorState error={agent.error} onRetry={agent.refetch} /> : null}
      {agent.data && !agent.data.agent ? <NoAgentYet /> : null}
      {result && !call ? <Result call={result} /> : null}
      {agent.data?.agent && !call ? <Start again={Boolean(result)} onStarted={setCall} /> : null}
      {call ? (
        <OnTheCall
          key={call.id}
          call={call}
          onEnded={(ended) => {
            setResult(ended);
            setCall(null);
          }}
        />
      ) : null}
    </div>
  );
}

function Start({ again, onStarted }) {
  const campaigns = useCampaigns();
  const start = useStartTest();
  const [draft, setDraft] = useState({ name: '', details: '', campaignId: '' });
  const bind = (key) => ({
    value: draft[key],
    onChange: (event) => setDraft({ ...draft, [key]: event.target.value }),
  });

  async function begin(event) {
    event.preventDefault();
    try {
      onStarted(
        await start.mutateAsync({
          ...(draft.name.trim() ? { name: draft.name.trim() } : {}),
          ...(draft.campaignId ? { campaignId: draft.campaignId } : {}),
          context: parseDetails(draft.details),
        }),
      );
    } catch {
      /* shown below */
    }
  }

  return (
    <Card>
      <CardHeader title={again ? 'Try another' : 'Who are you on this call?'} />
      <CardBody>
        <form onSubmit={begin} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" maxLength={80} {...bind('name')} />
            <Select
              label="Use a campaign’s brief"
              options={[
                { value: '', label: 'None' },
                ...(campaigns.data ?? []).map((row) => ({ value: row.id, label: row.name })),
              ]}
              {...bind('campaignId')}
            />
          </div>
          <TextArea
            label="What the agent already knows about you"
            rows={3}
            placeholder={'enquiry: Goa package\nbudget: 40,000'}
            hint="One per line, as name: value. In a campaign these are the extra columns of your list."
            {...bind('details')}
          />
          <FormError>{start.error?.message}</FormError>
          <Button type="submit" disabled={start.isPending}>
            <Mic className="size-4" aria-hidden="true" />
            {start.isPending ? 'Connecting…' : 'Start test call'}
          </Button>
        </form>
      </CardBody>
    </Card>
  );
}

const line = (role, text) => ({ role, text, at: new Date().toISOString() });

function OnTheCall({ call, onEnded }) {
  const say = useSayInTest();
  const end = useEndTest();
  const speech = useBrowserSpeech(call.language);
  const [turns, setTurns] = useState(() => [line('agent', call.say)]);
  const [text, setText] = useState('');
  const [aloud, setAloud] = useState(true);
  const [trouble, setTrouble] = useState(null);
  const [over, setOver] = useState(false);
  const busy = say.isPending || end.isPending;
  const { speak } = speech;
  // As on the phone, the agent speaks first.
  useEffect(() => speak(call.say), [speak, call.say]);

  async function reply(words) {
    if (!words || busy) return;
    speech.stop();
    setTrouble(null);
    setText('');
    setTurns((current) => [...current, line('contact', words)]);
    try {
      const turn = await say.mutateAsync({ id: call.id, text: words });
      setTurns((current) => [...current, line('agent', turn.say)]);
      if (aloud) speech.speak(turn.say);
      if (turn.action !== 'continue') setOver(turn.action);
    } catch {
      // Not heard: give the words back instead of losing them.
      setTurns((current) => current.slice(0, -1));
      setText(words);
    }
  }

  async function finish() {
    speech.stop();
    try {
      onEnded(await end.mutateAsync(call.id));
    } catch {
      /* shown below */
    }
  }

  const listen = () => {
    if (speech.listening) {
      speech.stop();
      return;
    }
    setTrouble(null);
    speech.listen({ onWords: setText, onFinal: reply, onError: setTrouble });
  };
  const mute = () => {
    speech.stop();
    setAloud(!aloud);
  };

  return (
    <Card>
      <CardHeader
        title="On the call"
        action={
          <div className="flex gap-2">
            {speech.canSpeak ? <SoundButton aloud={aloud} onClick={mute} /> : null}
            <Button size="sm" variant="danger" onClick={finish} disabled={busy}>
              <PhoneOff className="size-4" aria-hidden="true" />
              {end.isPending ? 'Marking the call…' : 'End call'}
            </Button>
          </div>
        }
      />
      <CardBody className="space-y-4">
        <div aria-live="polite">
          <Transcript turns={turns} />
          {say.isPending ? <p className="mt-2 text-sm text-ink-muted">Thinking…</p> : null}
        </div>
        {over ? (
          <p className="text-sm text-ink">
            {over === 'transfer'
              ? 'On a real call you would now be put through to your team.'
              : 'The agent has finished the call.'}{' '}
            End it here to see how it was marked.
          </p>
        ) : (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              reply(text.trim());
            }}
            className="flex flex-wrap items-end gap-2"
          >
            <Field
              label="Your reply"
              className="min-w-0 flex-1"
              value={text}
              maxLength={1000}
              autoComplete="off"
              onChange={(event) => setText(event.target.value)}
            />
            {speech.canListen ? (
              <Button
                variant={speech.listening ? 'danger' : 'secondary'}
                disabled={busy}
                aria-pressed={speech.listening}
                onClick={listen}
              >
                <Mic className="size-4" aria-hidden="true" />
                {speech.listening ? 'Listening…' : 'Speak'}
              </Button>
            ) : null}
            <Button type="submit" disabled={busy || !text.trim()}>
              <Send className="size-4" aria-hidden="true" />
              Send
            </Button>
          </form>
        )}
        {speech.canListen ? null : (
          <p className="text-sm text-ink-muted">
            This browser cannot listen. Type your replies, or use Chrome or Edge to speak.
          </p>
        )}
        <FormError>{trouble ?? say.error?.message ?? end.error?.message}</FormError>
      </CardBody>
    </Card>
  );
}

function SoundButton({ aloud, onClick }) {
  const Icon = aloud ? Volume2 : VolumeX;
  return (
    <Button size="sm" variant="ghost" onClick={onClick}>
      <Icon className="size-4" aria-hidden="true" />
      {aloud ? 'Mute' : 'Unmute'}
    </Button>
  );
}

function Result({ call }) {
  const learned = Object.entries(call.collected ?? {});
  return (
    <Card>
      <CardHeader
        title="How the agent marked it"
        action={
          <Button size="sm" variant="secondary" to={`/app/calling/calls?direction=TEST&call=${call.id}`}>
            Open the call
          </Button>
        }
      />
      <CardBody className="space-y-3 text-sm text-ink">
        <Outcome call={call} />
        {call.summary ? <p>{call.summary}</p> : null}
        {learned.length > 0 ? (
          <p className="text-ink-muted">
            Learned: {learned.map(([key, value]) => `${key.replace(/_/g, ' ')}: ${value}`).join(' · ')}
          </p>
        ) : null}
      </CardBody>
    </Card>
  );
}
