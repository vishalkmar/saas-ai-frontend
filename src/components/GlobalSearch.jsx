import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bot, Database, MessagesSquare, Search } from 'lucide-react';

import { Spinner } from '@/components/ui/states.jsx';
import { useWorkspaceSearch } from '@/lib/api/tenant.js';

const ICON = { agent: Bot, source: Database, conversation: MessagesSquare };

/**
 * Global workspace search (module 12.08).
 *
 * A command palette, not a search page: somebody looking for a document knows
 * its name and wants to be there, not to read a results page first. `⌘K` and
 * `Ctrl+K` open it, arrows move, Enter goes.
 *
 * Results come back as **one flat, ranked list** rather than grouped by type.
 * Grouping is the obvious shape and the wrong one here — it makes the reader
 * choose a category before they can choose a result, when the whole point is
 * that they already know what they are looking for.
 */
export function GlobalSearch() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef(null);

  const { data, isFetching } = useWorkspaceSearch(query);
  const results = data?.results ?? [];

  // Open on ⌘K / Ctrl+K from anywhere in the dashboard.
  useEffect(() => {
    const onKeyDown = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpen(true);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (open) {
      // A tick, so the input exists before it is focused.
      const id = setTimeout(() => inputRef.current?.focus(), 0);
      return () => clearTimeout(id);
    }
    setQuery('');
    setCursor(0);
    return undefined;
  }, [open]);

  // The cursor must never point past the end after results change underneath.
  useEffect(() => setCursor(0), [data]);

  function go(result) {
    if (!result) return;
    setOpen(false);
    navigate(result.link);
  }

  function onKeyDown(event) {
    if (event.key === 'Escape') {
      setOpen(false);
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setCursor((c) => Math.min(c + 1, Math.max(0, results.length - 1)));
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setCursor((c) => Math.max(c - 1, 0));
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      go(results[cursor]);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex items-center gap-2 rounded-lg border border-line px-2.5 py-1.5 text-sm text-ink-subtle transition hover:border-line-strong hover:text-ink-muted sm:w-56"
      >
        <Search className="size-4 shrink-0" aria-hidden />
        <span className="hidden flex-1 text-left sm:block">Search…</span>
        <kbd className="hidden rounded border border-line px-1 text-[10px] text-ink-subtle sm:block">
          ⌘K
        </kbd>
      </button>

      {open ? (
        <div className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-[12vh]">
          <button
            type="button"
            aria-label="Close search"
            className="absolute inset-0 bg-surface-inverse/30 backdrop-blur-sm"
            onClick={() => setOpen(false)}
          />

          <div
            role="dialog"
            aria-label="Search your workspace"
            className="relative w-full max-w-lg overflow-hidden rounded-xl border border-line bg-surface-raised shadow-2xl"
          >
            <div className="flex items-center gap-3 border-b border-line px-4">
              <Search className="size-4 shrink-0 text-ink-subtle" aria-hidden />
              <input
                ref={inputRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={onKeyDown}
                placeholder="Search agents, data sources and conversations…"
                aria-label="Search your workspace"
                className="w-full bg-transparent py-3.5 text-sm outline-none placeholder:text-ink-subtle"
              />
              {isFetching ? <Spinner className="size-4 shrink-0 text-ink-subtle" /> : null}
            </div>

            <div className="max-h-80 overflow-y-auto">
              {query.trim().length < 2 ? (
                <p className="px-4 py-8 text-center text-sm text-ink-subtle">Type at least two characters.</p>
              ) : results.length === 0 && !isFetching ? (
                <p className="px-4 py-8 text-center text-sm text-ink-subtle">
                  Nothing matches “{query.trim()}”.
                </p>
              ) : (
                <ul>
                  {results.map((result, index) => {
                    const Icon = ICON[result.type] ?? Search;

                    return (
                      <li key={`${result.type}:${result.id}`}>
                        <button
                          type="button"
                          onClick={() => go(result)}
                          onMouseEnter={() => setCursor(index)}
                          aria-current={index === cursor}
                          className={`flex w-full items-center gap-3 px-4 py-2.5 text-left transition ${
                            index === cursor ? 'bg-surface-sunken' : ''
                          }`}
                        >
                          <Icon className="size-4 shrink-0 text-ink-subtle" aria-hidden />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium text-ink">
                              {result.title}
                            </span>
                            <span className="block truncate text-xs text-ink-muted">{result.subtitle}</span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <p className="border-t border-line px-4 py-2 text-xs text-ink-subtle">
              ↑↓ to move · ↵ to open · esc to close
            </p>
          </div>
        </div>
      ) : null}
    </>
  );
}
