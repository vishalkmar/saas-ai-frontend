import { useEffect, useState } from 'react';
import { AlertTriangle, Check, Sparkles, X } from 'lucide-react';

import { Button } from '@/components/ui/Button.jsx';
import { ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import { useReviseTranscript, useSourceContent } from '@/lib/api/training.js';

/**
 * Reading and correcting what a machine heard (module 15.06).
 *
 * ## Why this screen exists
 *
 * A document's text is what the document says. A transcript is a **guess**. A
 * speech model mishears product names, spells people's names phonetically, and
 * turns industry jargon into the nearest common word — and those errors become
 * the passages the agent answers from, so it repeats them confidently. "Our
 * BLOOM filter" becoming "our bloom filter" is the kind of mistake nobody
 * traces back to an upload three weeks earlier.
 *
 * The customer is the only person who knows what was actually said.
 *
 * ## The editor is one plain textarea
 *
 * Not a rich editor, not per-segment fields. Somebody correcting a transcript
 * is reading it top to bottom and fixing words as they go; a form that makes
 * them click into each of forty timestamped rows turns a two-minute job into a
 * twenty-minute one, and they stop doing it.
 */
export function TranscriptReview({ dataSource, onClose }) {
  const { data, isPending, error, refetch } = useSourceContent(dataSource?.id);
  const revise = useReviseTranscript(dataSource?.id);

  const [draft, setDraft] = useState('');
  const [saved, setSaved] = useState(false);
  const [failure, setFailure] = useState(null);

  const passages = data?.chunks ?? [];
  const meta = data?.parsed?.meta ?? {};
  const isMachineGenerated = meta.generated === 'transcript';
  const wasEdited = meta.generated === 'transcript-edited';

  // Seeded from the stored passages, which are what the agent actually reads.
  // Showing the original file's text instead would let somebody "correct"
  // something that is not what is indexed.
  useEffect(() => {
    if (passages.length > 0) setDraft(passages.map((chunk) => chunk.content).join('\n\n'));
  }, [data]);

  const editable = ['AUDIO', 'VIDEO', 'IMAGE'].includes(dataSource?.type);

  async function save() {
    setFailure(null);
    try {
      await revise.mutateAsync(draft);
      setSaved(true);
    } catch (err) {
      setFailure(err.message ?? 'That could not be saved.');
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-4 sm:p-8">
      <button
        type="button"
        aria-label="Close"
        className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm"
        onClick={onClose}
      />

      <div
        role="dialog"
        aria-label={`What we read from ${dataSource?.name}`}
        className="relative w-full max-w-3xl rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
      >
        <header className="flex items-start justify-between gap-4 border-b border-slate-100 p-4 dark:border-slate-800">
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold text-slate-900 dark:text-white">
              {dataSource?.name}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {meta.wordCount ? `${meta.wordCount.toLocaleString()} words · ` : ''}
              {passages.length} {passages.length === 1 ? 'passage' : 'passages'}
              {meta.durationSeconds ? ` · ${Math.round(meta.durationSeconds / 60)} min` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
          >
            <X className="size-4" aria-hidden />
          </button>
        </header>

        <div className="space-y-4 p-4">
          {isPending ? (
            <SkeletonRows rows={6} />
          ) : error ? (
            <ErrorState error={error} onRetry={refetch} />
          ) : (
            <>
              {/*
                Machine output is labelled as such, and the label goes away once
                somebody has corrected it. A transcript presented as if a person
                typed it is a transcript nobody thinks to check.
              */}
              {isMachineGenerated ? (
                <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-100">
                  <Sparkles className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <span>
                    This was transcribed automatically. Speech models mishear names and technical terms —
                    worth reading before your agent starts answering from it.
                  </span>
                </p>
              ) : null}

              {wasEdited ? (
                <p className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400">
                  <Check className="size-4" aria-hidden />
                  Corrected by someone in your team.
                </p>
              ) : null}

              {(data?.parsed?.warnings ?? []).map((warning) => (
                <p
                  key={warning}
                  className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-300"
                >
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-500" aria-hidden />
                  {warning}
                </p>
              ))}

              {failure ? (
                <p
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
                >
                  {failure}
                </p>
              ) : null}

              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">
                  {editable ? 'What your agent will answer from' : 'What your agent read'}
                </span>
                <textarea
                  value={draft}
                  onChange={(event) => {
                    setDraft(event.target.value);
                    setSaved(false);
                  }}
                  readOnly={!editable}
                  rows={18}
                  spellCheck
                  className="w-full rounded-lg border border-slate-200 p-3 font-mono text-xs leading-relaxed read-only:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:read-only:bg-slate-900"
                />
              </label>

              {editable ? (
                <p className="text-xs text-slate-400">
                  Leave a blank line between passages. Saving replaces what the agent has learned from this
                  file; the original recording is untouched.
                </p>
              ) : (
                // A PDF says what it says. Offering an edit box here would
                // invite somebody to "fix" a document into disagreeing with
                // the file it came from.
                <p className="text-xs text-slate-400">
                  Documents are read as written, so there is nothing to correct here.
                </p>
              )}
            </>
          )}
        </div>

        <footer className="flex items-center justify-end gap-3 border-t border-slate-100 p-4 dark:border-slate-800">
          {saved ? (
            <span className="mr-auto flex items-center gap-1 text-sm text-emerald-600">
              <Check className="size-4" aria-hidden />
              Saved
            </span>
          ) : null}

          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          {editable ? (
            <Button onClick={save} disabled={revise.isPending || !draft.trim()}>
              {revise.isPending ? 'Saving…' : 'Save corrections'}
            </Button>
          ) : null}
        </footer>
      </div>
    </div>
  );
}
