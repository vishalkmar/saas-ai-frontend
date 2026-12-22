import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  BookOpen,
  Database,
  FileText,
  History,
  Lightbulb,
  MessageSquareQuote,
  Play,
  PlugZap,
  RotateCcw,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';

import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '@/components/ui/Card.jsx';
import { Field, FormError } from '@/components/ui/Field.jsx';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/states.jsx';
import {
  useDiscardDraft,
  usePersona,
  usePreview,
  usePromptGuidance,
  usePublishDraft,
  useRollback,
  useSaveDraft,
} from '@/lib/api/persona.js';
import { useAgentChoice } from '@/lib/api/answers.js';
import { useCan } from '@/lib/permissions.js';

/**
 * The persona editor (modules 19.02 and 19.07).
 *
 * ## Draft, preview, publish — in that order, deliberately
 *
 * Nothing here edits the live persona. Changes go into a draft, the draft can
 * be tried against the customer's real documents, and only then does publishing
 * change what their own customers hear. The screen is laid out in that order
 * because the middle step is the one people skip, and skipping it is how a
 * persona goes out with a restriction that blocks every question.
 *
 * ## Why the guidance is on screen rather than behind a help link
 *
 * Left with an empty box, people write "be helpful and professional", which
 * changes nothing, and then conclude the agent is bad. The guidance and the
 * per-draft hints are the product telling them what actually moves an answer.
 */

/** The fields the editor owns, and what an untouched form holds. */
const BLANK = {
  personaName: '',
  tone: '',
  systemPrompt: '',
  fallbackMessage: '',
  restrictedTopics: [],
  languages: ['en'],
  temperature: 0.2,
};

/**
 * The languages the agent is told it may answer in.
 *
 * A short list rather than a free-text box: the value is passed to the model as
 * an instruction, and "Engish" typed once would quietly do nothing for as long
 * as nobody noticed.
 */
const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'Hindi' },
  { code: 'mr', label: 'Marathi' },
  { code: 'bn', label: 'Bengali' },
  { code: 'ta', label: 'Tamil' },
  { code: 'te', label: 'Telugu' },
  { code: 'gu', label: 'Gujarati' },
  { code: 'fr', label: 'French' },
  { code: 'es', label: 'Spanish' },
  { code: 'de', label: 'German' },
  { code: 'ar', label: 'Arabic' },
];

export function PersonaStudio({ embedded = false }) {
  const Heading = embedded ? 'h2' : 'h1';
  // Shared with the rest of the Training Studio through the URL (`?agent=`).
  const { agents, agentId, setAgentId, isPending, error, refetch } = useAgentChoice();

  if (isPending) return <LoadingState label="Loading your workspace…" />;
  if (error) return <ErrorState error={error} onRetry={refetch} />;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Heading className={`${embedded ? 'text-xl' : 'text-2xl'} font-semibold text-ink`}>
            System Prompt
          </Heading>
          <p className="mt-1 text-sm text-ink-muted">
            How your agent answers: the core rules it always follows, the business instructions you write, and
            what it knows.
          </p>
        </div>

        {agents.length > 1 && !embedded ? (
          <label className="text-sm">
            <span className="mr-2 text-ink-muted">Agent</span>
            <select
              value={agentId}
              onChange={(event) => setAgentId(event.target.value)}
              className="rounded-lg border border-line-strong bg-surface-raised px-3 py-2 text-sm text-ink"
            >
              {agents.map((agent) => (
                <option key={agent.id} value={agent.id}>
                  {agent.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </header>

      {agents.length === 0 ? (
        <EmptyState
          title="No agents yet"
          description="An agent is created with your workspace. If you are seeing this, contact support."
        />
      ) : (
        <PersonaEditor key={agentId} agentId={agentId} />
      )}
    </div>
  );
}

// =============================================================================

function PersonaEditor({ agentId }) {
  const can = useCan();
  const persona = usePersona(agentId);
  const guidance = usePromptGuidance();

  const saveDraft = useSaveDraft(agentId);
  const discardDraft = useDiscardDraft(agentId);
  const publishDraft = usePublishDraft(agentId);
  const rollback = useRollback(agentId);

  const [form, setForm] = useState(null);
  const [topicInput, setTopicInput] = useState('');

  /*
   * The form is seeded from the draft when there is one, and from the live
   * version when there is not — so opening the editor shows what the agent is
   * doing right now rather than an empty box beside an agent that is already
   * answering.
   */
  const source = persona.data?.draft ?? persona.data?.live;

  useEffect(() => {
    if (!source || form) return;
    setForm({
      ...BLANK,
      personaName: source.personaName ?? '',
      tone: source.tone ?? '',
      systemPrompt: source.systemPrompt ?? '',
      fallbackMessage: source.fallbackMessage ?? '',
      restrictedTopics: source.restrictedTopics ?? [],
      languages: source.languages?.length ? source.languages : ['en'],
      temperature: source.temperature ?? 0.2,
    });
  }, [source, form]);

  const dirty = useMemo(() => {
    if (!form || !source) return false;
    return (
      form.personaName !== (source.personaName ?? '') ||
      form.tone !== (source.tone ?? '') ||
      form.systemPrompt !== (source.systemPrompt ?? '') ||
      form.fallbackMessage !== (source.fallbackMessage ?? '') ||
      form.temperature !== (source.temperature ?? 0.2) ||
      form.restrictedTopics.join(' ') !== (source.restrictedTopics ?? []).join(' ') ||
      form.languages.join(' ') !== (source.languages?.length ? source.languages : ['en']).join(' ')
    );
  }, [form, source]);

  if (persona.isLoading || !form) return <LoadingState label="Loading the persona…" />;
  if (persona.isError) return <ErrorState error={persona.error} onRetry={persona.refetch} />;

  const { live, draft, versions } = persona.data;
  const set = (field) => (event) => setForm({ ...form, [field]: event.target.value });

  const addTopic = () => {
    const topic = topicInput.trim();
    if (!topic || form.restrictedTopics.includes(topic)) return;
    setForm({ ...form, restrictedTopics: [...form.restrictedTopics, topic] });
    setTopicInput('');
  };

  const removeTopic = (topic) =>
    setForm({
      ...form,
      restrictedTopics: form.restrictedTopics.filter((entry) => entry !== topic),
    });

  const payload = {
    personaName: form.personaName.trim(),
    tone: form.tone.trim() || null,
    systemPrompt: form.systemPrompt.trim(),
    fallbackMessage: form.fallbackMessage.trim(),
    restrictedTopics: form.restrictedTopics,
    languages: form.languages,
    temperature: Number(form.temperature),
  };

  const saveError = fieldErrors(saveDraft.error);
  const publishError = fieldErrors(publishDraft.error);

  return (
    <div className="space-y-6">
      <Layers knowledge={persona.data.knowledge} live={live} draft={draft} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-6">
          <Card>
            <CardHeader
              title="Business instructions"
              description="Layer 2 — who the agent works for, who is asking, and how it should sound. Saved as a draft; customers only see it after you publish. The core rules still apply on top and cannot be switched off."
              action={
                <Badge tone={draft ? 'warning' : 'success'}>
                  {draft
                    ? 'Unpublished draft'
                    : live.isDefault
                      ? 'Using the default'
                      : `Live · v${live.version}`}
                </Badge>
              }
            />

            <CardBody className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label="Name"
                  value={form.personaName}
                  onChange={set('personaName')}
                  placeholder="Nina"
                  maxLength={60}
                  hint="What the agent calls itself. Customers see it in every channel."
                  error={saveError.personaName}
                />
                <Field
                  label="Tone"
                  value={form.tone}
                  onChange={set('tone')}
                  placeholder="warm, brisk, formal"
                  maxLength={60}
                  hint="A word or two works best."
                  error={saveError.tone}
                />
              </div>

              {/* 2026-12-22: the platform's tested instructions, one click away. */}
              {persona.data?.recommended && form.systemPrompt !== persona.data.recommended ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface-sunken p-3 text-sm">
                  <p className="min-w-0 flex-1 basis-64 text-ink-muted">
                    <strong className="text-ink">Recommended instructions</strong> — about 500 lines that teach the agent to
                    read every source, list everything asked for, and answer in clean, structured form in the asker’s
                    language. Replaces the prompt below; review, then publish.
                  </p>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setForm({ ...form, systemPrompt: persona.data.recommended })}
                  >
                    Use the recommended instructions
                  </Button>
                </div>
              ) : null}

              <TextArea
                label="Prompt"
                value={form.systemPrompt}
                onChange={set('systemPrompt')}
                rows={form.systemPrompt.length > 2000 ? 18 : 7}
                maxLength={40000}
                placeholder="You are the support assistant for Northwind Tools, a UK supplier of workshop machinery. Most people asking are trade customers who already own the equipment."
                hint="Say who the agent works for and who is asking. That is what changes its answers."
                error={saveError.systemPrompt}
              />

              <TextArea
                label="When it cannot answer"
                value={form.fallbackMessage}
                onChange={set('fallbackMessage')}
                rows={2}
                maxLength={1000}
                placeholder="I do not have that in my notes. Our team can help — support@example.com."
                hint="This is what someone actually reads when your documents do not cover their question."
                error={saveError.fallbackMessage}
              />

              <fieldset>
                <legend className="text-sm font-medium text-ink">Answers in</legend>
                <p className="mt-1 text-sm text-ink-muted">
                  Your documents can be in one language and the answer in another. At least one is required.
                </p>

                <div className="mt-2 flex flex-wrap gap-2">
                  {LANGUAGES.map((language) => {
                    const on = form.languages.includes(language.code);
                    return (
                      <label
                        key={language.code}
                        className={`cursor-pointer rounded-full border px-3 py-1 text-sm ${
                          on
                            ? 'border-brand-500 bg-brand-50 text-link'
                            : 'border-line-strong bg-surface text-ink-muted hover:text-ink'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={on}
                          className="sr-only"
                          onChange={() =>
                            setForm({
                              ...form,
                              // Never empty: an agent told it may answer in no
                              // language is one with nothing to say.
                              languages: on
                                ? form.languages.filter((code) => code !== language.code).length > 0
                                  ? form.languages.filter((code) => code !== language.code)
                                  : form.languages
                                : [...form.languages, language.code],
                            })
                          }
                        />
                        {language.label}
                      </label>
                    );
                  })}
                </div>

                {saveError.languages ? <FormError>{saveError.languages}</FormError> : null}
              </fieldset>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Never discuss"
              description="Blocked in both directions: the agent will not raise these, and a question mentioning one is answered with your fallback message. Use whole phrases — a single common word blocks far more than you expect."
            />

            <CardBody className="space-y-3">
              <div className="flex gap-2">
                <input
                  value={topicInput}
                  onChange={(event) => setTopicInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      addTopic();
                    }
                  }}
                  placeholder="competitor pricing"
                  maxLength={80}
                  className="flex-1 rounded-lg border border-line-strong bg-surface-raised px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-brand-500/40"
                />
                <Button variant="secondary" type="button" onClick={addTopic}>
                  Add
                </Button>
              </div>

              {saveError.restrictedTopics ? <FormError>{saveError.restrictedTopics}</FormError> : null}

              {form.restrictedTopics.length === 0 ? (
                <p className="text-sm text-ink-muted">Nothing is restricted.</p>
              ) : (
                <ul className="flex flex-wrap gap-2">
                  {form.restrictedTopics.map((topic) => (
                    <li key={topic}>
                      <button
                        type="button"
                        onClick={() => removeTopic(topic)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-surface px-3 py-1 text-sm text-ink hover:border-danger hover:text-danger"
                      >
                        {topic}
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        <span className="sr-only">Remove {topic}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>

          <PreviewPanel agentId={agentId} config={payload} />

          {/* --- what happens to the draft ------------------------------------ */}

          <Card>
            <CardBody className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm text-ink-muted">
                {dirty
                  ? 'Unsaved changes.'
                  : draft
                    ? 'Draft saved. Not live until you publish.'
                    : 'Nothing to publish.'}
              </div>

              <div className="flex flex-wrap gap-2">
                {draft && can('prompt:edit') ? (
                  <Button
                    variant="ghost"
                    onClick={() => {
                      discardDraft.mutate(undefined, { onSuccess: () => setForm(null) });
                    }}
                    disabled={discardDraft.isPending}
                  >
                    Discard draft
                  </Button>
                ) : null}

                {can('prompt:edit') ? (
                  <Button
                    variant="secondary"
                    onClick={() => saveDraft.mutate(payload)}
                    disabled={!dirty || saveDraft.isPending}
                  >
                    {saveDraft.isPending ? 'Saving…' : 'Save draft'}
                  </Button>
                ) : null}

                {can('prompt:edit') && can('prompt:publish') ? (
                  <Button
                    onClick={() =>
                      /*
                       * Save first when there are unsaved changes, so Publish
                       * always publishes what is on screen. Publishing a draft that
                       * is one edit behind the form is the kind of surprise nobody
                       * forgives.
                       */
                      dirty
                        ? saveDraft.mutate(payload, { onSuccess: () => publishDraft.mutate() })
                        : publishDraft.mutate()
                    }
                    disabled={(!dirty && !draft) || saveDraft.isPending || publishDraft.isPending}
                  >
                    <Send className="mr-1.5 h-4 w-4" aria-hidden="true" />
                    {publishDraft.isPending ? 'Publishing…' : 'Publish'}
                  </Button>
                ) : null}
              </div>
            </CardBody>
          </Card>

          {saveError.form ? <FormError>{saveError.form}</FormError> : null}
          {publishError.form ? <FormError>{publishError.form}</FormError> : null}
        </div>

        <aside className="space-y-6">
          <Hints hints={draft?.hints ?? []} />
          <WhatItKnows knowledge={persona.data.knowledge} />
          <CoreRules rules={persona.data.coreRules} />
          <Versions versions={versions} rollback={can('prompt:publish') ? rollback : null} />
          <Guidance sections={guidance.data ?? []} />
        </aside>
      </div>
    </div>
  );
}

// =============================================================================

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

/**
 * The three layers an answer is built from (2026-11-18): the platform's core
 * rules, the business instructions written here, and the knowledge it answers
 * from. Shown together because "why did it say that?" is answered by all three.
 */
function Layers({ knowledge, live, draft }) {
  const known = knowledge
    ? [
        plural(knowledge.documents.ready, 'document'),
        plural(knowledge.trainedAnswers.published, 'trained answer'),
        plural(knowledge.liveApis.enabled, 'live API'),
      ].join(' · ')
    : 'Your documents and training';
  let instructions = `Live version ${live.version}`;
  if (draft) instructions = 'Draft not published yet';
  else if (live.isDefault) instructions = 'The default instructions';
  const layers = [
    { key: 'L1', icon: ShieldCheck, title: 'Core rules', text: 'Always on. Set by the platform.' },
    { key: 'L2', icon: FileText, title: 'Business instructions', text: instructions },
    { key: 'L3', icon: BookOpen, title: 'What it knows', text: known },
  ];
  return (
    <ol className="grid gap-3 sm:grid-cols-3" aria-label="How an answer is built">
      {layers.map(({ key, icon: Icon, title, text }) => (
        <li key={key} className="flex gap-3 rounded-xl border border-line bg-surface-raised p-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-50 text-link">
            <Icon className="size-4" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block text-xs font-semibold text-ink-subtle">{key}</span>
            <span className="block text-sm font-medium text-ink">{title}</span>
            <span className="block truncate text-xs text-ink-muted">{text}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

function WhatItKnows({ knowledge }) {
  if (!knowledge) return null;
  const { documents, trainedAnswers, liveApis, databaseConnected } = knowledge;
  const documentNote =
    [
      documents.processing ? `${documents.processing} processing` : null,
      documents.failed ? `${documents.failed} failed` : null,
    ]
      .filter(Boolean)
      .join(', ') || `${documents.chunks} passages indexed`;
  const rows = [
    {
      icon: BookOpen,
      label: 'Documents',
      value: `${documents.ready} ready`,
      note: documentNote,
      to: '/app/knowledge',
    },
    {
      icon: MessageSquareQuote,
      label: 'Trained answers',
      value: `${trainedAnswers.published} published`,
      note: trainedAnswers.drafts ? `${trainedAnswers.drafts} drafts to review` : 'Sent word for word',
      to: '/app/training?tab=answers',
    },
    {
      icon: PlugZap,
      label: 'Live APIs',
      value: `${liveApis.enabled} on`,
      note: `${liveApis.total} configured`,
      to: '/app/training?tab=live-apis',
    },
    {
      icon: Database,
      label: 'Database',
      value: databaseConnected ? 'Connected' : 'Not connected',
      note: 'Read-only questions about your data',
      to: '/app/integrations',
    },
  ];
  return (
    <Card>
      <CardHeader
        title="What it knows"
        description="The instructions shape how it answers; this is what it answers from."
      />
      <CardBody>
        <ul className="space-y-3">
          {rows.map(({ icon: Icon, label, value, note, to }) => (
            <li key={label} className="flex items-start gap-3">
              <Icon className="mt-0.5 size-4 shrink-0 text-ink-subtle" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <Link to={to} className="text-sm font-medium text-link hover:underline">
                  {label}
                </Link>
                <span className="block text-xs text-ink-muted">{note}</span>
              </span>
              <span className="text-sm text-ink">{value}</span>
            </li>
          ))}
        </ul>
      </CardBody>
    </Card>
  );
}

function CoreRules({ rules }) {
  if (!rules?.length) return null;
  return (
    <Card>
      <CardHeader
        title="Core rules"
        description="Layer 1 — applied to every answer, after your instructions. They cannot be edited or switched off."
      />
      <CardBody>
        <ol className="space-y-2.5">
          {rules.map((rule) => (
            <li key={rule.title} className="flex gap-2 text-sm">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
              <span>
                <span className="font-medium text-ink">{rule.title}.</span>{' '}
                <span className="text-ink-muted">{rule.text}</span>
              </span>
            </li>
          ))}
        </ol>
      </CardBody>
    </Card>
  );
}

// =============================================================================

/**
 * Try the persona on screen against the customer's real documents (19.04).
 *
 * The unsaved form is sent, not the saved draft — a preview of something other
 * than what you are looking at is worse than no preview, because it is
 * confidently wrong.
 */
function PreviewPanel({ agentId, config }) {
  const [question, setQuestion] = useState('');
  const preview = usePreview(agentId);
  const result = preview.data?.data;

  return (
    <Card>
      <CardHeader
        title="Try it"
        description="Runs against your real documents with the persona above. Nothing is saved and no conversation is recorded."
      />

      <CardBody className="space-y-4">
        <div className="flex gap-2">
          <input
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && question.trim()) {
                preview.mutate({ question: question.trim(), config });
              }
            }}
            placeholder="Ask what your customers ask"
            maxLength={4000}
            className="flex-1 rounded-lg border border-line-strong bg-surface-raised px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-brand-500/40"
          />
          <Button
            onClick={() => preview.mutate({ question: question.trim(), config })}
            disabled={!question.trim() || preview.isPending}
          >
            <Play className="mr-1.5 h-4 w-4" aria-hidden="true" />
            {preview.isPending ? 'Asking…' : 'Ask'}
          </Button>
        </div>

        {preview.isError ? <FormError>{fieldErrors(preview.error).form}</FormError> : null}

        {result?.answer ? (
          <div className="space-y-3">
            <div
              className={`rounded-lg border px-3.5 py-3 text-sm ${
                result.answer.answered
                  ? 'border-line bg-surface text-ink'
                  : 'border-warning/30 bg-warning-soft text-ink'
              }`}
            >
              {result.answer.text}
            </div>

            {!result.answer.answered ? (
              <p className="text-sm text-ink-muted">
                <AlertTriangle className="mr-1.5 inline h-4 w-4" aria-hidden="true" />
                {reasonText(result.answer.reason)}
              </p>
            ) : null}

            {result.answer.citations?.length > 0 ? (
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Sources</h4>
                <ul className="mt-1.5 space-y-1.5">
                  {result.answer.citations.map((citation) => (
                    <li key={citation.chunkId} className="text-sm text-ink-muted">
                      <span className="font-medium text-ink">[{citation.marker}]</span> {citation.label}
                      {citation.inferred ? (
                        <span className="ml-1.5 text-xs text-ink-subtle">(not cited directly)</span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {/* The trace is why an answer is diagnosable rather than mysterious. */}
            <details className="text-sm">
              <summary className="cursor-pointer text-ink-muted hover:text-ink">
                What it did ({result.answer.latencyMs} ms)
              </summary>
              <ol className="mt-2 space-y-1 border-l border-line pl-3">
                {result.answer.trace.map((entry, index) => (
                  <li key={`${entry.step}-${index}`} className="text-xs text-ink-muted">
                    <span className="font-medium text-ink">{entry.step}</span> · {stepDetail(entry)}
                  </li>
                ))}
              </ol>
            </details>
          </div>
        ) : null}
      </CardBody>
    </Card>
  );
}

function Hints({ hints }) {
  if (hints.length === 0) return null;

  return (
    <Card>
      <CardHeader title="Worth a look" />
      <CardBody>
        <ul className="space-y-2.5">
          {hints.map((hint) => (
            <li key={hint.key} className="flex gap-2 text-sm text-ink-muted">
              <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
              {hint.message}
            </li>
          ))}
        </ul>
      </CardBody>
    </Card>
  );
}

function Versions({ versions, rollback }) {
  return (
    <Card>
      <CardHeader
        title="History"
        description="Rolling back is instant and keeps every version."
        action={<History className="h-4 w-4 text-ink-subtle" aria-hidden="true" />}
      />

      <CardBody>
        {versions.length === 0 ? (
          <p className="text-sm text-ink-muted">Nothing published yet.</p>
        ) : (
          <ul aria-label="Version history" className="space-y-2.5">
            {versions.map((version) => (
              <li key={version.id} className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm text-ink">
                    v{version.version}
                    {version.isLive ? (
                      <Badge tone="success" className="ml-2">
                        Live
                      </Badge>
                    ) : null}
                  </p>
                  <p className="truncate text-xs text-ink-muted">
                    {version.personaName} ·{' '}
                    {new Date(version.createdAt).toLocaleDateString(undefined, {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </p>
                </div>

                {version.isLive || !rollback ? null : (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => rollback.mutate(version.version)}
                    disabled={rollback.isPending}
                  >
                    <RotateCcw className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                    Use
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  );
}

function Guidance({ sections }) {
  if (sections.length === 0) return null;

  return (
    <Card>
      <CardHeader
        title="Writing a good persona"
        action={<BookOpen className="h-4 w-4 text-ink-subtle" aria-hidden="true" />}
      />

      <CardBody className="space-y-3">
        {sections.map((section) => (
          <details key={section.title} className="text-sm">
            <summary className="cursor-pointer font-medium text-ink">{section.title}</summary>
            <p className="mt-1.5 text-ink-muted">{section.body}</p>

            {section.examples?.map((example) => (
              <div key={example.good} className="mt-2.5 space-y-1.5">
                <p className="rounded border border-danger/25 bg-danger-soft px-2.5 py-1.5 text-xs text-ink">
                  {example.bad}
                </p>
                <p className="rounded border border-success/25 bg-success-soft px-2.5 py-1.5 text-xs text-ink">
                  {example.good}
                </p>
                <p className="text-xs text-ink-muted">{example.why}</p>
              </div>
            ))}
          </details>
        ))}
      </CardBody>
    </Card>
  );
}

// =============================================================================

function TextArea({ label, hint, error, className = '', ...props }) {
  return (
    <label className={`block ${className}`}>
      <span className="block text-sm font-medium text-ink">{label}</span>
      <textarea
        {...props}
        className={`mt-1.5 block w-full rounded-lg border bg-surface-raised px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-brand-500/40 ${
          error ? 'border-danger' : 'border-line-strong'
        }`}
      />
      {error ? (
        <span role="alert" className="mt-1.5 block text-sm text-danger">
          {error}
        </span>
      ) : (
        hint && <span className="mt-1.5 block text-sm text-ink-muted">{hint}</span>
      )}
    </label>
  );
}

/**
 * Turn the API's per-field problems into something each input can show.
 *
 * The backend returns one entry per problem with the field it belongs to, so a
 * restricted topic that would block every answer is reported next to the topic
 * list rather than as a banner covering the whole form.
 */
function fieldErrors(error) {
  if (!error) return {};

  const details = Array.isArray(error.details) ? error.details : [];
  const byField = {};

  for (const problem of details) {
    const field = problem.field ?? problem.path?.[0] ?? 'form';
    // First problem per field wins; a stack of messages under one input is how
    // people end up reading none of them.
    byField[field] ??= problem.message;
  }

  byField.form ??= details.length > 0 ? undefined : error.message;
  return byField;
}

function reasonText(reason) {
  switch (reason) {
    case 'no_context':
      return 'Nothing in your documents was close enough to answer this. Add a source that covers it, or accept that the fallback is the right reply.';
    case 'model_declined':
      return 'Documents were found, but the agent judged that they do not answer this question.';
    case 'restricted_topic':
      return 'Blocked by one of your restricted topics.';
    case 'generation_failed':
      return 'The model could not be reached. Your fallback was shown instead.';
    default:
      return 'The fallback was used.';
  }
}

function stepDetail(entry) {
  if (entry.step === 'retrieve') return `${entry.found} passage(s), ${entry.tookMs} ms`;
  if (entry.step === 'decide') return entry.why ?? `${entry.passages} passage(s)`;
  if (entry.step === 'generate') return entry.failed ? entry.error : entry.model;
  if (entry.step === 'guardrail') return entry.blocked ? `blocked · ${entry.topic}` : 'passed';
  if (entry.step === 'cite') return `${entry.cited} of ${entry.of}`;
  if (entry.step === 'rewrite') return entry.skipped ?? `→ ${entry.to}`;
  return '';
}
