import { useState } from 'react';
import {
  CheckCheck,
  ClipboardPaste,
  Download,
  FileSpreadsheet,
  MessageSquareQuote,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';

import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody } from '@/components/ui/Card.jsx';
import { Dialog } from '@/components/ui/Dialog.jsx';
import { Field, FormError } from '@/components/ui/Field.jsx';
import { useConfirm, useToast } from '@/components/ui/feedback.jsx';
import { PageHeader } from '@/components/ui/PageHeader.jsx';
import { Select } from '@/components/ui/Select.jsx';
import { Tabs } from '@/components/ui/Tabs.jsx';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import {
  exportAnswers,
  useAgentChoice,
  useBulkAnswers,
  useCreateAnswer,
  useDeleteAnswer,
  useImportAnswers,
  useSetAnswerStatus,
  useTestAnswer,
  useTrainedAnswers,
  useUpdateAnswer,
} from '@/lib/api/answers.js';
import { useCan } from '@/lib/permissions.js';

/**
 * AI Questions Training (2026-11-18).
 *
 * Pairs of a question and the exact answer to send. The agent checks these
 * before it searches documents, and sends a matching answer word for word.
 * Imported and pasted pairs arrive as drafts and go live only when published.
 */
export function AnswersPage({ embedded = false }) {
  const can = useCan();
  const mayEdit = can('answers:edit');
  const { agents, agentId, setAgentId, isPending, error, refetch } = useAgentChoice();
  const [tab, setTab] = useState('all');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null); // null | 'new' | answer
  const [dialog, setDialog] = useState(null); // 'bulk' | 'import'
  const toast = useToast();

  const filters = {
    ...(tab === 'all' ? {} : { status: tab }),
    ...(search.trim() ? { search: search.trim() } : {}),
    limit: 200,
  };
  const list = useTrainedAnswers(agentId, filters);
  const publishAll = useSetAnswerStatus(agentId);

  if (isPending) return <SkeletonRows rows={6} className="p-6" />;
  if (error) return <ErrorState error={error} onRetry={refetch} />;

  const counts = list.data?.counts ?? { DRAFT: 0, PUBLISHED: 0 };

  return (
    <div className={embedded ? 'space-y-6' : 'mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6'}>
      <PageHeader
        level={embedded ? 2 : 1}
        title="AI Questions Training"
        description="Questions your agent answers word for word — checked before it searches your documents, so the important answers are always exactly yours."
        meta={
          agents.length > 1 && !embedded ? (
            <Select
              label="Agent"
              hideLabel
              value={agentId}
              onChange={(event) => setAgentId(event.target.value)}
              options={agents.map((agent) => ({ value: agent.id, label: agent.name }))}
            />
          ) : null
        }
        actions={
          agentId ? (
            <>
              <Button
                variant="secondary"
                onClick={() =>
                  exportAnswers(agentId).catch((e) =>
                    toast.error('Could not export', { description: e.message }),
                  )
                }
              >
                <Download className="size-4" aria-hidden="true" /> Export CSV
              </Button>
              {mayEdit ? (
                <>
                  <Button variant="secondary" onClick={() => setDialog('import')}>
                    <Upload className="size-4" aria-hidden="true" /> Import
                  </Button>
                  <Button variant="secondary" onClick={() => setDialog('bulk')}>
                    <ClipboardPaste className="size-4" aria-hidden="true" /> Bulk add
                  </Button>
                  <Button onClick={() => setEditing('new')}>
                    <Plus className="size-4" aria-hidden="true" /> Add question
                  </Button>
                </>
              ) : null}
            </>
          ) : null
        }
      />

      {!agentId ? (
        <Card>
          <CardBody>
            <EmptyState
              title="No agent to train yet"
              description="Your first agent is created when your workspace is activated."
            />
          </CardBody>
        </Card>
      ) : (
        <>
          <HowItWorks />

          {counts.DRAFT > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning/40 bg-warning-soft px-4 py-3 text-sm">
              <p className="text-ink">
                <strong>{counts.DRAFT}</strong> {counts.DRAFT === 1 ? 'answer is' : 'answers are'} waiting for
                review. Drafts are never sent to customers.
              </p>
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" onClick={() => setTab('DRAFT')}>
                  Review drafts
                </Button>
                {mayEdit ? (
                  <Button
                    size="sm"
                    disabled={publishAll.isPending}
                    onClick={() =>
                      publishAll.mutate(
                        { allDrafts: true, status: 'PUBLISHED' },
                        {
                          onSuccess: (result) =>
                            toast.success(`${result.updated} published — the agent uses them now`),
                          onError: (e) => toast.error('Could not publish', { description: e.message }),
                        },
                      )
                    }
                  >
                    <CheckCheck className="size-4" aria-hidden="true" /> Publish all
                  </Button>
                ) : null}
              </div>
            </div>
          ) : null}

          <TryQuestion agentId={agentId} />

          <div className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <Tabs
                label="Filter trained answers"
                value={tab}
                onChange={setTab}
                tabs={[
                  { id: 'all', label: 'All', count: counts.DRAFT + counts.PUBLISHED },
                  { id: 'PUBLISHED', label: 'Published', count: counts.PUBLISHED },
                  { id: 'DRAFT', label: 'Drafts', count: counts.DRAFT },
                ]}
              />
              <label className="relative block w-full sm:w-64">
                <span className="sr-only">Search questions and answers</span>
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle"
                  aria-hidden="true"
                />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search questions and answers"
                  className="h-9 w-full rounded-lg border border-line-strong bg-surface-raised pl-9 pr-3 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-brand-500/40"
                />
              </label>
            </div>

            {list.isPending ? <SkeletonRows rows={4} /> : null}
            {list.error ? <ErrorState error={list.error} onRetry={list.refetch} /> : null}
            {list.data && list.data.items.length === 0 ? (
              <Card>
                <CardBody>
                  <EmptyState
                    icon={MessageSquareQuote}
                    title={search || tab !== 'all' ? 'Nothing matches' : 'No trained questions yet'}
                    description={
                      search || tab !== 'all'
                        ? 'Try another search or filter.'
                        : 'Add the questions customers ask most — timings, prices, address, refunds — with the exact answer to send.'
                    }
                    action={
                      search || tab !== 'all' || !mayEdit ? null : (
                        <Button onClick={() => setEditing('new')}>
                          <Plus className="size-4" aria-hidden="true" /> Add your first question
                        </Button>
                      )
                    }
                  />
                </CardBody>
              </Card>
            ) : null}
            <ul className="space-y-3">
              {list.data?.items.map((item) => (
                <AnswerRow key={item.id} agentId={agentId} item={item} onEdit={() => setEditing(item)} />
              ))}
            </ul>
            {list.data && list.data.total > list.data.items.length ? (
              <p className="text-center text-xs text-ink-muted">
                Showing {list.data.items.length} of {list.data.total}. Search to find the rest, or export them
                all.
              </p>
            ) : null}
          </div>
        </>
      )}

      {editing ? (
        <AnswerDialog
          agentId={agentId}
          answer={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
        />
      ) : null}
      {dialog === 'bulk' ? (
        <BulkDialog agentId={agentId} onClose={() => setDialog(null)} onDone={() => setTab('DRAFT')} />
      ) : null}
      {dialog === 'import' ? (
        <ImportDialog agentId={agentId} onClose={() => setDialog(null)} onDone={() => setTab('DRAFT')} />
      ) : null}
    </div>
  );
}

function HowItWorks() {
  const steps = [
    [
      'Add a question and its answer',
      'Plus the other ways people ask it — “timings?”, “when are you open?”.',
    ],
    ['Publish it', 'Imported and pasted pairs wait as drafts, so nothing unread reaches a customer.'],
    [
      'The agent answers word for word',
      'A matching question gets your answer exactly — typos and Hinglish included. Anything else goes on to your documents.',
    ],
  ];
  return (
    <ol className="grid gap-3 sm:grid-cols-3">
      {steps.map(([title, text], index) => (
        <li key={title} className="flex gap-3 rounded-xl border border-line bg-surface-raised p-3">
          <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-50 text-sm font-semibold text-link">
            {index + 1}
          </span>
          <span>
            <span className="block text-sm font-medium text-ink">{title}</span>
            <span className="text-xs text-ink-muted">{text}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

function TryQuestion({ agentId }) {
  const [question, setQuestion] = useState('');
  const test = useTestAnswer(agentId);
  const result = test.data;
  return (
    <Card>
      <CardBody className="space-y-3">
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (question.trim()) test.mutate(question.trim());
          }}
        >
          <div className="min-w-0 flex-1">
            <Field
              label="Try a question"
              value={question}
              maxLength={500}
              placeholder="e.g. timings kya hai"
              onChange={(event) => setQuestion(event.target.value)}
            />
          </div>
          <Button type="submit" variant="secondary" disabled={!question.trim() || test.isPending}>
            <Sparkles className="size-4" aria-hidden="true" /> Test
          </Button>
        </form>
        {test.error ? <FormError>{test.error.message}</FormError> : null}
        {result?.matched ? (
          <div
            className="rounded-lg border border-success/30 bg-success-soft/50 p-3 text-sm"
            aria-live="polite"
          >
            <p className="text-xs text-ink-muted">
              Matches “{result.matchedText}” ({Math.round(result.score * 100)}%)
              {result.answer.status === 'DRAFT' ? ' — a draft: publish it to use it' : ''}
            </p>
            <p className="mt-1 whitespace-pre-wrap text-ink">{result.answer.answer}</p>
          </div>
        ) : null}
        {result && !result.matched ? (
          <p className="rounded-lg bg-surface-sunken p-3 text-sm text-ink-muted" aria-live="polite">
            No trained answer matches. The agent will search your documents for this one.
          </p>
        ) : null}
      </CardBody>
    </Card>
  );
}

function AnswerRow({ agentId, item, onEdit }) {
  const can = useCan();
  const status = useSetAnswerStatus(agentId);
  const remove = useDeleteAnswer(agentId);
  const confirm = useConfirm();
  const toast = useToast();
  const draft = item.status === 'DRAFT';

  return (
    <li className="rounded-xl border border-line bg-surface-raised p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-medium text-ink">{item.question}</h3>
            <Badge tone={draft ? 'warning' : 'success'}>{draft ? 'Draft' : 'Published'}</Badge>
            {item.source !== 'manual' ? (
              <Badge>{item.source === 'bulk' ? 'Pasted' : 'Imported'}</Badge>
            ) : null}
          </div>
          {item.variations.length ? (
            <ul className="flex flex-wrap gap-1" aria-label="Also asked as">
              {item.variations.map((variation) => (
                <li
                  key={variation}
                  className="rounded-full bg-surface-sunken px-2 py-0.5 text-xs text-ink-muted"
                >
                  {variation}
                </li>
              ))}
            </ul>
          ) : null}
          <p className="line-clamp-3 whitespace-pre-wrap text-sm text-ink-muted">{item.answer}</p>
          <p className="text-xs text-ink-subtle">
            {item.hits ? `Answered ${item.hits} time${item.hits === 1 ? '' : 's'}` : 'Not used yet'}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {can('answers:edit') ? (
            <>
              <Button
                size="sm"
                variant={draft ? 'primary' : 'ghost'}
                disabled={status.isPending}
                onClick={() =>
                  status.mutate(
                    { ids: [item.id], status: draft ? 'PUBLISHED' : 'DRAFT' },
                    { onError: (e) => toast.error('Could not change it', { description: e.message }) },
                  )
                }
              >
                {draft ? 'Publish' : 'Unpublish'}
              </Button>
              <Button size="sm" variant="ghost" aria-label={`Edit “${item.question}”`} onClick={onEdit}>
                <Pencil className="size-4" aria-hidden="true" />
              </Button>
            </>
          ) : null}
          {can('answers:delete') ? (
            <Button
              size="sm"
              variant="ghost"
              aria-label={`Delete “${item.question}”`}
              disabled={remove.isPending}
              onClick={async () => {
                const ok = await confirm({
                  title: 'Delete this trained answer?',
                  description: `“${item.question}” will go back to being answered from your documents.`,
                  confirmLabel: 'Delete',
                  destructive: true,
                });
                if (ok) {
                  remove.mutate(item.id, {
                    onError: (e) => toast.error('Could not delete', { description: e.message }),
                  });
                }
              }}
            >
              <Trash2 className="size-4 text-danger" aria-hidden="true" />
            </Button>
          ) : null}
        </div>
      </div>
    </li>
  );
}

function AnswerDialog({ agentId, answer, onClose }) {
  const create = useCreateAnswer(agentId);
  const update = useUpdateAnswer(agentId);
  const toast = useToast();
  const [question, setQuestion] = useState(answer?.question ?? '');
  const [reply, setReply] = useState(answer?.answer ?? '');
  const [variations, setVariations] = useState(answer?.variations ?? []);
  const [draft, setDraft] = useState('');
  const busy = create.isPending || update.isPending;
  const failure = create.error ?? update.error;

  const addVariation = () => {
    const text = draft.trim();
    if (text && !variations.some((v) => v.toLowerCase() === text.toLowerCase()) && variations.length < 20) {
      setVariations([...variations, text]);
    }
    setDraft('');
  };

  const save = () => {
    const pending =
      draft.trim() && !variations.includes(draft.trim()) ? [...variations, draft.trim()] : variations;
    const body = { question: question.trim(), answer: reply.trim(), variations: pending };
    const done = {
      onSuccess: () => {
        toast.success(answer ? 'Saved' : 'Added — the agent uses it now');
        onClose();
      },
    };
    if (answer) update.mutate({ id: answer.id, ...body }, done);
    else create.mutate(body, done);
  };

  return (
    <Dialog
      open
      side="right"
      size="md"
      scrollBody
      dismissible={!busy}
      onClose={onClose}
      title={answer ? 'Edit trained answer' : 'Add a question'}
      description="The answer is sent exactly as you write it."
      footer={
        <>
          <Button variant="secondary" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={busy || !question.trim() || !reply.trim()} onClick={save}>
            {answer ? 'Save' : 'Add and publish'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {failure ? <FormError>{failure.message}</FormError> : null}
        <Field
          label="Question"
          value={question}
          maxLength={500}
          placeholder="What are your timings?"
          onChange={(event) => setQuestion(event.target.value)}
          data-autofocus
        />
        <div>
          <label htmlFor="trained-answer" className="block text-sm font-medium text-ink">
            Answer
          </label>
          <textarea
            id="trained-answer"
            rows={6}
            maxLength={4000}
            value={reply}
            onChange={(event) => setReply(event.target.value)}
            placeholder="We are open 10am to 7pm, Monday to Saturday."
            className="mt-1.5 block w-full rounded-lg border border-line-strong bg-surface-raised px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-brand-500/40"
          />
          <p className="mt-1 text-right text-xs text-ink-subtle">{reply.length}/4000</p>
        </div>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-ink">
            Other ways people ask it ({variations.length}/20)
          </legend>
          {variations.length ? (
            <ul className="flex flex-wrap gap-1">
              {variations.map((variation) => (
                <li
                  key={variation}
                  className="flex items-center gap-1 rounded-full bg-surface-sunken py-0.5 pl-2 pr-1 text-xs text-ink"
                >
                  {variation}
                  <button
                    type="button"
                    aria-label={`Remove “${variation}”`}
                    onClick={() => setVariations(variations.filter((v) => v !== variation))}
                    className="rounded-full p-0.5 hover:bg-surface-raised"
                  >
                    <X className="size-3" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <Field
                label="Add a variation"
                value={draft}
                maxLength={500}
                placeholder="When are you open?"
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    addVariation();
                  }
                }}
              />
            </div>
            <Button variant="secondary" onClick={addVariation} disabled={!draft.trim()}>
              Add
            </Button>
          </div>
          <p className="text-xs text-ink-muted">
            Small typos and Hinglish are matched anyway — add the genuinely different phrasings.
          </p>
        </fieldset>
      </div>
    </Dialog>
  );
}

const BULK_EXAMPLE = `Q: What are your timings?
A: 10am to 7pm, Monday to Saturday.
V: When are you open? | Opening hours

Q: Where are you located?
A: 12 MG Road, Pune.`;

function BulkDialog({ agentId, onClose, onDone }) {
  const bulk = useBulkAnswers(agentId);
  const toast = useToast();
  const [text, setText] = useState('');
  return (
    <Dialog
      open
      size="lg"
      dismissible={!bulk.isPending}
      onClose={onClose}
      title="Bulk add questions"
      description="Paste many at once. They are added as drafts for you to review and publish."
      footer={
        <>
          <Button variant="secondary" disabled={bulk.isPending} onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={bulk.isPending || !text.trim()}
            onClick={() =>
              bulk.mutate(text, {
                onSuccess: (result) => {
                  toast.success(`${result.added} added as drafts`, { description: summary(result) });
                  onDone();
                  onClose();
                },
              })
            }
          >
            Add as drafts
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {bulk.error ? <FormError>{bulk.error.message}</FormError> : null}
        <label htmlFor="bulk-text" className="block text-sm font-medium text-ink">
          Questions and answers
        </label>
        <textarea
          id="bulk-text"
          rows={12}
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={BULK_EXAMPLE}
          className="block w-full rounded-lg border border-line-strong bg-surface-raised px-3 py-2 font-mono text-xs text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-brand-500/40"
        />
        <div className="rounded-lg bg-surface-sunken p-3 text-xs text-ink-muted">
          <p className="font-medium text-ink">Two formats work</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            <li>
              <code>Q:</code> / <code>A:</code> blocks (answers can be several lines), with optional{' '}
              <code>V:</code> variations split by <code>|</code>.
            </li>
            <li>
              One pair per line: <code>question | answer</code> — or two columns copied straight from a
              spreadsheet.
            </li>
          </ul>
        </div>
      </div>
    </Dialog>
  );
}

function ImportDialog({ agentId, onClose, onDone }) {
  const upload = useImportAnswers(agentId);
  const toast = useToast();
  const [file, setFile] = useState(null);
  return (
    <Dialog
      open
      size="md"
      dismissible={!upload.isPending}
      onClose={onClose}
      title="Import questions"
      description="From a CSV or an Excel file. Everything arrives as drafts."
      footer={
        <>
          <Button variant="secondary" disabled={upload.isPending} onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={upload.isPending || !file}
            onClick={() =>
              upload.mutate(file, {
                onSuccess: (result) => {
                  toast.success(`${result.added} imported as drafts`, { description: summary(result) });
                  onDone();
                  onClose();
                },
              })
            }
          >
            Import
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {upload.error ? <FormError>{upload.error.message}</FormError> : null}
        <label className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed border-line-strong p-6 text-center hover:bg-surface-sunken">
          <FileSpreadsheet className="size-8 text-ink-subtle" aria-hidden="true" />
          <span className="text-sm font-medium text-ink">
            {file ? file.name : 'Choose a .csv or .xlsx file'}
          </span>
          <span className="text-xs text-ink-muted">Up to 5 MB and 1,000 questions at a time</span>
          <input
            type="file"
            accept=".csv,.xlsx,.txt,text/csv"
            className="sr-only"
            aria-label="Questions file"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          />
        </label>
        <div className="rounded-lg bg-surface-sunken p-3 text-xs text-ink-muted">
          <p className="font-medium text-ink">Columns</p>
          <p className="mt-1">
            A header row with <strong>Question</strong> and <strong>Answer</strong> (and optionally{' '}
            <strong>Variations</strong>, split by <code>|</code>). Without a header, the first column is the
            question and the second the answer. An export from this page imports straight back.
          </p>
          <p className="mt-1">Questions you have already trained are skipped, not duplicated.</p>
        </div>
      </div>
    </Dialog>
  );
}

function summary(result) {
  const parts = [];
  if (result.duplicates) parts.push(`${result.duplicates} already trained`);
  if (result.skipped) parts.push(`${result.skipped} without a question or answer`);
  return parts.length ? `Skipped: ${parts.join(', ')}.` : 'Review them under Drafts, then publish.';
}
