import { AlertTriangle, ExternalLink, RefreshCw } from 'lucide-react';

import { Button } from '@/components/ui/Button.jsx';
import { useRecrawl, useSetRefresh } from '@/lib/api/training.js';
import { formatDateTime } from '@/lib/format.js';

/**
 * What a crawl actually read, and when it will read it again (module 16.06).
 *
 * ## Why the page list matters more than it looks
 *
 * A customer points at `docs.acme.com` and gets back "34 pages". The only
 * question they have next is *which* 34 — because the answer to "why doesn't
 * my agent know about pricing?" is usually "the pricing page was not among
 * them", and nothing else on the screen can tell them that.
 *
 * Skipped pages are shown for the same reason. A page the site's robots.txt
 * disallowed, or that answered 404, is a fact about their site that they can
 * act on; hiding it turns a five-second answer into a support ticket.
 */
export function CrawlDetails({ source, onFailure }) {
  const recrawl = useRecrawl();
  const setRefresh = useSetRefresh(source.id);

  const pages = source.crawl?.pages ?? [];
  const warnings = source.crawl?.warnings ?? [];

  const run = async (action) => {
    try {
      await action();
    } catch (error) {
      onFailure?.(error.message ?? 'That did not work.');
    }
  };

  return (
    <div className="space-y-3 border-t border-slate-100 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-900/40">
      <div className="flex flex-wrap items-center gap-3">
        <Button
          size="sm"
          variant="secondary"
          disabled={recrawl.isPending}
          onClick={() => run(() => recrawl.mutateAsync(source.id))}
        >
          <RefreshCw className="size-3.5" aria-hidden />
          {recrawl.isPending ? 'Queuing…' : 'Read it again now'}
        </Button>

        <label className="flex items-center gap-2 text-sm">
          <span className="text-slate-500">Automatically</span>
          <select
            value={source.refreshInterval ?? ''}
            disabled={setRefresh.isPending}
            onChange={(event) => run(() => setRefresh.mutateAsync(event.target.value || null))}
            className="rounded-lg border border-slate-200 px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="">Never</option>
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
          </select>
        </label>

        {source.nextRefreshAt ? (
          <span className="text-xs text-slate-400">Next: {formatDateTime(source.nextRefreshAt)}</span>
        ) : null}
      </div>

      {warnings.map((warning) => (
        <p
          key={warning}
          className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-100"
        >
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {warning}
        </p>
      ))}

      {pages.length > 0 ? (
        <details className="text-sm">
          <summary className="cursor-pointer text-slate-600 hover:text-slate-900 dark:text-slate-300">
            {pages.length} {pages.length === 1 ? 'page' : 'pages'} read
          </summary>

          {/*
            Scrolls rather than growing: a 50-page crawl inside a table row
            would push everything below it off the screen.
          */}
          <ul className="mt-2 max-h-64 space-y-1 overflow-y-auto pr-1">
            {pages.map((page) => (
              <li key={page.url} className="flex items-baseline gap-2">
                <a
                  href={page.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-w-0 items-center gap-1 text-xs text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  <span className="truncate">{page.title || page.url}</span>
                  <ExternalLink className="size-3 shrink-0" aria-hidden />
                </a>
                <span className="shrink-0 text-xs text-slate-400">{page.blocks} blocks</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
