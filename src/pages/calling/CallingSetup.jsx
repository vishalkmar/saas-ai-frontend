import { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

import { Checkbox, TextArea } from '@/components/calling/parts.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '@/components/ui/Card.jsx';
import { useToast } from '@/components/ui/feedback.jsx';
import { Field, FormError } from '@/components/ui/Field.jsx';
import { PageHeader } from '@/components/ui/PageHeader.jsx';
import { Select } from '@/components/ui/Select.jsx';
import { ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import { PURPOSES, fieldError, options } from '@/lib/calling.js';
import { useCallingAgent, useCreateCallingAgent, useUpdateCallingAgent } from '@/lib/api/calling.js';
import { useAuth } from '@/lib/auth-context.jsx';
import { formatEnum } from '@/lib/format.js';
import { useCan } from '@/lib/permissions.js';

/** Who the agent is, how it sounds, what it says and when it may ring. */
export function CallingSetup() {
  const { data, isPending, error, refetch } = useCallingAgent();
  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader
        className="mb-0"
        title="Voice & Script"
        description={
          data?.agent
            ? 'How it sounds, what it says and when it may ring.'
            : 'Create your calling agent. A workspace has one, and everything here can be changed later.'
        }
        actions={
          data?.agent ? (
            <Button variant="secondary" to="/app/calling/test">
              Test call
            </Button>
          ) : null
        }
      />
      {isPending ? <SkeletonRows rows={6} /> : null}
      {error && !data ? <ErrorState error={error} onRetry={refetch} /> : null}
      {data ? <SetupForm key={data.agent?.id ?? 'new'} agent={data.agent} choices={data.options} /> : null}
    </div>
  );
}

const DAYS = [
  [1, 'Mon'],
  [2, 'Tue'],
  [3, 'Wed'],
  [4, 'Thu'],
  [5, 'Fri'],
  [6, 'Sat'],
  [0, 'Sun'],
];

const EDITABLE = [
  'name',
  'companyName',
  'purpose',
  'language',
  'voice',
  'tone',
  'opening',
  'instructions',
  'questions',
  'voicemailMessage',
  'transferNumber',
  'recordCalls',
  'maxCallMinutes',
  'windowStart',
  'windowEnd',
  'days',
  'timezone',
  'maxAttempts',
  'retryMinutes',
];
const editable = (agent) => Object.fromEntries(EDITABLE.map((key) => [key, agent[key] ?? '']));

/** A short name for a question's answer. Not every script has a–z. */
function questionKey(label, taken) {
  const base =
    label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^[^a-z]+|_+$/g, '')
      .slice(0, 34) || 'question';
  let key = base;
  for (let n = 2; taken.has(key); n += 1) key = `${base}_${n}`;
  taken.add(key);
  return key;
}

function withKeys(questions) {
  const taken = new Set(questions.map((entry) => entry.key).filter(Boolean));
  return questions
    .filter((entry) => entry.label.trim())
    .map((entry) => ({ key: entry.key || questionKey(entry.label, taken), label: entry.label.trim() }));
}

function timezones(current) {
  const all = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [];
  // Some browsers list Asia/Calcutta and not Asia/Kolkata: keep what is saved.
  return [...new Set([current, 'Asia/Kolkata', ...all])]
    .filter(Boolean)
    .map((zone) => ({ value: zone, label: zone.replace(/_/g, ' ') }));
}

function SetupForm({ agent, choices }) {
  const can = useCan();
  const { tenant } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const create = useCreateCallingAgent();
  const update = useUpdateCallingAgent();
  const saving = agent ? update : create;
  const mayEdit = can('calling:manage');

  const [draft, setDraft] = useState(() =>
    agent
      ? editable(agent)
      : {
          name: '',
          companyName: tenant?.name ?? '',
          purpose: 'LEAD',
          language: 'hi-IN',
          voice: '',
          tone: 'friendly',
          opening: '',
          instructions: '',
        },
  );
  const set = (key, value) => setDraft((current) => ({ ...current, [key]: value }));
  const bind = (key) => ({
    value: draft[key],
    onChange: (event) => set(key, event.target.value),
    error: fieldError(saving.error, key),
  });

  const language = choices.languages.find((entry) => entry.id === draft.language) ?? choices.languages[0];
  // A voice belongs to a language: changing one picks a voice that speaks it.
  const voice = language.voices.some((entry) => entry.id === draft.voice) ? draft.voice : language.voices[0].id;

  async function save(event) {
    event.preventDefault();
    try {
      if (agent) {
        const saved = await update.mutateAsync({
          ...draft,
          voice,
          questions: withKeys(draft.questions),
          voicemailMessage: draft.voicemailMessage.trim() || null,
        });
        setDraft(editable(saved));
        toast.success('Saved. It applies from the next thing the agent says.');
      } else {
        await create.mutateAsync({ ...draft, voice });
        toast.success('Your calling agent is ready to test');
        navigate('/app/calling');
      }
    } catch {
      /* shown in the form */
    }
  }

  const submitLabel = agent ? 'Save changes' : 'Create calling agent';
  return (
    <form onSubmit={save}>
      <fieldset disabled={!mayEdit} className="space-y-6">
        <legend className="sr-only">The calling agent</legend>
        {mayEdit ? null : <p className="text-sm text-ink-muted">Only an Owner can change the calling agent.</p>}

        <Card>
          <CardHeader title="Who is calling" />
          <CardBody className="grid gap-4 sm:grid-cols-2">
            <Field label="Agent’s name" required maxLength={40} placeholder="Asha" {...bind('name')} />
            <Field label="Company it calls for" required maxLength={80} {...bind('companyName')} />
            <Select
              label="What the calls are for"
              className="sm:col-span-2"
              hint={choices.purposes.find((entry) => entry.id === draft.purpose)?.goal}
              options={options(PURPOSES)}
              {...bind('purpose')}
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Voice"
            description="How it sounds on the phone. The browser test uses your computer’s own voices, which sound different."
          />
          <CardBody className="grid gap-4 sm:grid-cols-3">
            <Select
              label="Language and accent"
              options={choices.languages.map((entry) => ({
                value: entry.id,
                label: `${entry.label} — ${entry.accent}`,
              }))}
              {...bind('language')}
            />
            <Select
              label="Voice"
              value={voice}
              onChange={(event) => set('voice', event.target.value)}
              options={language.voices.map((entry) => ({
                value: entry.id,
                label: `${entry.label} (${entry.gender})`,
              }))}
            />
            <Select
              label="Tone"
              options={choices.tones.map((entry) => ({ value: entry.id, label: formatEnum(entry.id) }))}
              hint={choices.tones.find((entry) => entry.id === draft.tone)?.description}
              {...bind('tone')}
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="What it says" />
          <CardBody className="space-y-4">
            {agent ? (
              <div>
                <p className="text-sm font-medium text-ink">First words, as saved</p>
                <p className="mt-1.5 rounded-lg bg-surface-sunken p-3 text-sm text-ink">{agent.firstWords}</p>
              </div>
            ) : null}
            <TextArea
              label="Opening line"
              rows={2}
              maxLength={500}
              placeholder="क्या आप अभी दो मिनट बात कर सकते हैं?"
              hint="In the call’s language. It follows a fixed sentence saying who is calling and that it is an automated assistant."
              {...bind('opening')}
            />
            <TextArea
              label="Instructions"
              rows={7}
              maxLength={6000}
              placeholder="The offer, prices, what to ask, what never to promise, when to stop."
              hint="In any language. What is true for one campaign only goes in that campaign’s brief."
              {...bind('instructions')}
            />
            {agent ? <Questions value={draft.questions} onChange={(value) => set('questions', value)} /> : null}
          </CardBody>
        </Card>

        {agent ? <Rules draft={draft} set={set} bind={bind} hours={choices.hours} /> : null}

        <FormError>{saving.error?.message}</FormError>
        {mayEdit ? (
          <div className="flex justify-end">
            <Button type="submit" disabled={saving.isPending}>
              {saving.isPending ? 'Saving…' : submitLabel}
            </Button>
          </div>
        ) : null}
      </fieldset>
    </form>
  );
}

/** What it should find out; each answer appears on the call as learned. */
function Questions({ value, onChange }) {
  return (
    <div>
      <p className="text-sm font-medium text-ink">Find out on every call</p>
      <ul className="mt-2 space-y-2">
        {value.map((entry, index) => (
          <li key={entry.key || `new-${index}`} className="flex items-center gap-2">
            <input
              aria-label={`Question ${index + 1}`}
              value={entry.label}
              maxLength={200}
              onChange={(event) =>
                onChange(value.map((row, at) => (at === index ? { ...row, label: event.target.value } : row)))
              }
              className="block w-full rounded-lg border border-line-strong bg-surface-raised px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-500/40"
            />
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Remove question ${index + 1}`}
              onClick={() => onChange(value.filter((_, at) => at !== index))}
            >
              <Trash2 className="size-4" aria-hidden="true" />
            </Button>
          </li>
        ))}
      </ul>
      {value.length < 15 ? (
        <Button
          variant="secondary"
          size="sm"
          className="mt-2"
          onClick={() => onChange([...value, { key: '', label: '' }])}
        >
          <Plus className="size-4" aria-hidden="true" />
          Add a question
        </Button>
      ) : null}
    </div>
  );
}

function Rules({ draft, set, bind, hours }) {
  const zones = useMemo(() => timezones(draft.timezone), [draft.timezone]);
  const clock = [];
  for (let hour = hours.earliest; hour <= hours.latest; hour += 1) {
    clock.push({ value: hour, label: `${String(hour).padStart(2, '0')}:00` });
  }
  const toggleDay = (day) =>
    set('days', draft.days.includes(day) ? draft.days.filter((entry) => entry !== day) : [...draft.days, day]);

  return (
    <>
      <Card>
        <CardHeader title="When it may ring" description="In the time zone of the people being called." />
        <CardBody className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Select label="From" options={clock} {...bind('windowStart')} />
            <Select label="Until" options={clock} {...bind('windowEnd')} />
            <Select
              label="Time zone"
              options={zones}
              {...bind('timezone')}
            />
          </div>
          <div role="group" aria-label="Days" className="flex flex-wrap gap-4">
            {DAYS.map(([day, label]) => (
              <Checkbox key={day} label={label} checked={draft.days.includes(day)} onChange={() => toggleDay(day)} />
            ))}
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Longest call (minutes)" type="number" min="1" max="30" {...bind('maxCallMinutes')} />
            <Field
              label="Tries per person"
              type="number"
              min="1"
              max="5"
              hint="When busy or not answered."
              {...bind('maxAttempts')}
            />
            <Field label="Minutes between tries" type="number" min="15" max="2880" {...bind('retryMinutes')} />
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Voicemail, people and recording" />
        <CardBody className="space-y-4">
          <TextArea
            label="Message to leave on voicemail"
            rows={2}
            maxLength={400}
            hint="Blank: it hangs up and tries again later."
            {...bind('voicemailMessage')}
          />
          <Field
            label="Put people through to"
            type="tel"
            hint="When somebody asks for a person. Blank: calls are never put through."
            {...bind('transferNumber')}
          />
          <Checkbox
            label="Record calls"
            hint="The agent says so at the start of every call."
            checked={draft.recordCalls}
            onChange={(event) => set('recordCalls', event.target.checked)}
          />
        </CardBody>
      </Card>
    </>
  );
}
