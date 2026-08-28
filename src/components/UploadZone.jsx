import { useCallback, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, FileUp, X } from 'lucide-react';

import { Button } from '@/components/ui/Button.jsx';
import { trainingKeys, uploadFile } from '@/lib/api/training.js';
import { formatBytes } from '@/lib/format.js';

/**
 * Drag, drop, and watch it go (module 13.08).
 *
 * ## One queue on the client, one file at a time on the wire
 *
 * Dropping twelve files starts twelve uploads in most implementations, which
 * saturates the customer's upstream, makes every individual progress bar crawl,
 * and turns one flaky connection into twelve failed uploads. Here the files
 * queue and go up in order, so the first one finishes quickly and the person
 * can see it worked before the rest are done.
 *
 * ## Failures stay on screen
 *
 * A file that is rejected keeps its row, with the reason the server gave.
 * Clearing it automatically would leave somebody who looked away for ten
 * seconds with no idea that four of their nine files never made it.
 */
export function UploadZone({ agentId, accept, maxUploadMb, disabled, disabledReason }) {
  const queryClient = useQueryClient();
  const [dragging, setDragging] = useState(false);
  /** @type {[Array<{id: string, name: string, size: number, status: string, percent: number, error: string|null}>, Function]} */
  const [items, setItems] = useState([]);
  const runningRef = useRef(false);
  const queueRef = useRef([]);

  const patchItem = useCallback((id, patch) => {
    setItems((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }, []);

  const drain = useCallback(async () => {
    if (runningRef.current) return;
    runningRef.current = true;

    try {
      while (queueRef.current.length > 0) {
        const next = queueRef.current.shift();
        patchItem(next.id, { status: 'uploading', percent: 0 });

        try {
          await uploadFile({
            file: next.file,
            agentId,
            onProgress: (percent) => patchItem(next.id, { percent }),
          });
          patchItem(next.id, { status: 'done', percent: 100 });
        } catch (error) {
          patchItem(next.id, { status: 'failed', error: error.message ?? 'That did not work.' });
        }

        // After each file, not at the end: the queue table should fill in as
        // things land, rather than staying empty until the last one finishes.
        queryClient.invalidateQueries({ queryKey: trainingKeys.all });
      }
    } finally {
      runningRef.current = false;
    }
  }, [agentId, patchItem, queryClient]);

  const enqueue = useCallback(
    (fileList) => {
      const files = Array.from(fileList ?? []);
      if (files.length === 0) return;

      const queued = files.map((file) => ({
        id: `${file.name}:${file.size}:${crypto.randomUUID()}`,
        name: file.name,
        size: file.size,
        file,
        status: 'queued',
        percent: 0,
        error: null,
      }));

      setItems((current) => [...queued.map(({ file: _file, ...rest }) => rest), ...current]);
      queueRef.current.push(...queued);
      void drain();
    },
    [drain],
  );

  const onDrop = (event) => {
    event.preventDefault();
    setDragging(false);
    if (!disabled) enqueue(event.dataTransfer.files);
  };

  return (
    <div className="space-y-3">
      {/*
        A label, not a div with a click handler. The file input stays a real
        input so the keyboard reaches it, screen readers announce it, and the
        whole zone is the label's hit area for free.
      */}
      <label
        onDragOver={(event) => {
          event.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed px-6 py-10 text-center transition ${
          disabled
            ? 'cursor-not-allowed border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900/50'
            : dragging
              ? 'border-indigo-400 bg-indigo-50 dark:border-indigo-500 dark:bg-indigo-950/30'
              : 'border-slate-300 hover:border-slate-400 dark:border-slate-700 dark:hover:border-slate-600'
        }`}
      >
        <input
          type="file"
          multiple
          accept={accept}
          disabled={disabled}
          className="sr-only"
          onChange={(event) => {
            enqueue(event.target.files);
            // Cleared so re-picking the same file fires `change` again — the
            // obvious way to retry after a failure.
            event.target.value = '';
          }}
        />
        <FileUp className={`size-6 ${disabled ? 'text-slate-300' : 'text-slate-400'}`} aria-hidden />
        {disabled ? (
          <p className="text-sm text-slate-500">{disabledReason ?? 'Uploading is not available.'}</p>
        ) : (
          <>
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              Drop files here, or click to choose
            </p>
            <p className="text-xs text-slate-400">
              Up to {maxUploadMb}MB each. Several at a time is fine — they upload one after another.
            </p>
          </>
        )}
      </label>

      {items.length > 0 ? (
        <ul className="space-y-1.5">
          {items.map((item) => (
            <li key={item.id} className="rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700">
              <div className="flex items-center gap-3">
                <StatusIcon status={item.status} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-slate-800 dark:text-slate-100">
                    {item.name}
                  </span>
                  <span className="text-xs text-slate-400">
                    {formatBytes(item.size)}
                    {item.status === 'uploading' ? ` · ${item.percent}%` : ''}
                    {item.status === 'queued' ? ' · waiting' : ''}
                    {item.status === 'done' ? ' · uploaded, now processing' : ''}
                  </span>
                </span>
                {item.status === 'done' || item.status === 'failed' ? (
                  <button
                    type="button"
                    onClick={() => setItems((c) => c.filter((i) => i.id !== item.id))}
                    aria-label={`Dismiss ${item.name}`}
                    className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
                  >
                    <X className="size-3.5" aria-hidden />
                  </button>
                ) : null}
              </div>

              {item.status === 'uploading' ? (
                <div
                  className="mt-2 h-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
                  role="progressbar"
                  aria-valuenow={item.percent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`Uploading ${item.name}`}
                >
                  <div
                    className="h-full rounded-full bg-indigo-500 transition-[width]"
                    style={{ width: `${item.percent}%` }}
                  />
                </div>
              ) : null}

              {item.error ? (
                <p className="mt-1.5 text-xs text-red-600 dark:text-red-400">{item.error}</p>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      {items.some((item) => item.status === 'failed' || item.status === 'done') ? (
        <Button
          size="sm"
          variant="ghost"
          onClick={() =>
            setItems((current) =>
              current.filter((item) => item.status !== 'done' && item.status !== 'failed'),
            )
          }
        >
          Clear finished
        </Button>
      ) : null}
    </div>
  );
}

function StatusIcon({ status }) {
  if (status === 'done') return <CheckCircle2 className="size-4 shrink-0 text-emerald-500" aria-hidden />;
  if (status === 'failed') return <AlertCircle className="size-4 shrink-0 text-red-500" aria-hidden />;
  return <FileUp className="size-4 shrink-0 text-slate-400" aria-hidden />;
}
