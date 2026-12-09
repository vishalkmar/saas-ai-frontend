import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';

import { useOpenApi } from '@/lib/api/docs.js';
import { DOC_SEARCH } from '@/config/docs-catalog.js';

/**
 * Search across the documentation (module 27.07).
 *
 * ## No search service, and no index to keep in sync
 *
 * The corpus is a couple of dozen page sections and a dozen endpoints. That is
 * small enough to match in the browser, in under a millisecond, with no server
 * to run, no index to rebuild on deploy, and nothing that can silently go stale
 * — which is the usual failure of a documentation search: it keeps answering
 * from the index of a version that is no longer deployed.
 *
 * The endpoint half of the corpus is built from the live OpenAPI document, so a
 * new endpoint becomes searchable the moment it is deployed, without anybody
 * remembering to add it here.
 *
 * If the docs ever outgrow this, the replacement is a real index — not a bigger
 * version of this.
 */

/** The hand-written pages, and what each section is about. */
const LEGACY_PAGES = [
  {
    path: '/docs',
    title: 'Getting started',
    terms: 'quickstart first request install sdk key refusal answered test live',
  },
  {
    path: '/docs#refusals',
    title: 'A refusal is not an error',
    terms: 'answered false reason refusal 200 not an error guess',
  },
  {
    path: '/docs/authentication',
    title: 'Authentication',
    terms: 'api key bearer token authorization header sk_live sk_test pk_web',
  },
  {
    path: '/docs/authentication#scopes',
    title: 'Scopes',
    terms: 'scope chat read train reports permission 403 forbidden agent binding',
  },
  {
    path: '/docs/authentication#sessions',
    title: 'Sessions are not API keys',
    terms: 'jwt session dashboard token expires rejected 401',
  },
  {
    path: '/docs/authentication#rotation',
    title: 'If a key leaks',
    terms: 'revoke rotate leaked compromised replace hash',
  },
  {
    path: '/docs/sdks',
    title: 'SDK install',
    terms:
      'npm pip composer node python php java go golang csharp c# dotnet ruby package install dependency language',
  },
  {
    path: '/docs/sdks#streaming',
    title: 'Streaming',
    terms: 'stream sse server-sent events token chunk realtime',
  },
  {
    path: '/docs/sdks#threads',
    title: 'Continuing a conversation',
    terms: 'externalid thread conversation continue ticket session history',
  },
  {
    path: '/docs/endpoints',
    title: 'Core endpoints',
    terms:
      'reference openapi endpoints paths parameters responses example request sample curl java go csharp ruby',
  },
  {
    path: '/docs/training',
    title: 'Training API',
    terms: 'documents train upload text content knowledge base indexed',
  },
  {
    path: '/docs/training#status',
    title: 'Document statuses',
    terms: 'status indexed failed parsing chunking embedding polling ready 202',
  },
  {
    path: '/docs/training#websites',
    title: 'Adding a website',
    terms: 'website crawl url robots depth pages',
  },
  {
    path: '/docs/webhooks',
    title: 'Webhooks',
    terms: 'webhook endpoint events subscribe callback https signature verify hmac',
  },
  {
    path: '/docs/webhooks#verifying',
    title: 'Verifying a webhook signature',
    terms: 'signature hmac sha256 x-signature secret replay timestamp raw body',
  },
  {
    path: '/docs/webhooks#retries',
    title: 'Webhook retries',
    terms: 'retry attempts backoff failed disabled idempotent duplicate',
  },
  {
    path: '/docs/limits',
    title: 'Rate limits & errors',
    terms: 'rate limit 429 retry-after error code status 401 403 404 422 500',
  },
  {
    path: '/docs/limits#retrying',
    title: 'What to retry',
    terms: 'retry backoff jitter network failure timeout double charge',
  },
  {
    path: '/docs/changelog',
    title: 'Changelog',
    terms: 'changelog release notes version history breaking deprecated',
  },
];

const PAGES = [
  ...new Map(
    [...LEGACY_PAGES, ...DOC_SEARCH].map((page) => [
      page.path,
      {
        ...page,
        terms: `${page.terms} ${LEGACY_PAGES.find((entry) => entry.path === page.path)?.terms ?? ''}`,
      },
    ]),
  ).values(),
];

export function DocsSearch() {
  const spec = useOpenApi();
  const navigate = useNavigate();

  const [query, setQuery] = useState('');
  const [highlighted, setHighlighted] = useState(0);
  const containerRef = useRef(null);
  const listId = useId();

  /*
   * The endpoints are folded into the same corpus, from the live document, so
   * "how do I close a conversation" finds the endpoint as well as the prose.
   */
  const corpus = useMemo(() => {
    const endpoints = Object.entries(spec.data?.paths ?? {}).flatMap(([path, operations]) =>
      Object.entries(operations)
        .filter(([method]) => /^(get|post|put|patch|delete|head|options)$/.test(method))
        .map(([method, operation]) => ({
          path: `/docs/endpoints#${slug(`${method}-${path}`)}`,
          title: `${method.toUpperCase()} ${path}`,
          terms: `${operation.summary ?? ''} ${operation.description ?? ''} ${operation.tags?.join(' ') ?? ''} ${path}`,
        })),
    );

    return [...PAGES, ...endpoints];
  }, [spec.data]);

  const results = useMemo(() => search(corpus, query), [corpus, query]);

  // Close on a click outside, which is the gesture people actually make.
  useEffect(() => {
    if (!query) return undefined;

    const onClick = (event) => {
      if (!containerRef.current?.contains(event.target)) setQuery('');
    };

    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [query]);

  const go = (result) => {
    if (!result) return;
    setQuery('');
    navigate(result.path);
  };

  const onKeyDown = (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setHighlighted((index) => Math.max(0, Math.min(index + 1, results.length - 1)));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setHighlighted((index) => Math.max(index - 1, 0));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      go(results[highlighted]);
    } else if (event.key === 'Escape') {
      setQuery('');
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
        <input
          type="search"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={Boolean(query)}
          aria-controls={query ? listId : undefined}
          aria-activedescendant={query && results[highlighted] ? `${listId}-${highlighted}` : undefined}
          aria-label="Search the documentation"
          placeholder="Search the docs…"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setHighlighted(0);
          }}
          onKeyDown={onKeyDown}
          className="w-full rounded-lg border border-line-strong bg-surface-raised py-2 pl-9 pr-3 text-sm text-ink"
        />
      </div>

      {query ? (
        <div className="absolute right-0 z-20 mt-1 max-h-[65vh] w-full min-w-64 overflow-y-auto rounded-lg border border-line bg-surface-raised shadow-lg">
          {results.length === 0 ? (
            <p id={listId} role="status" className="px-3 py-3 text-sm text-ink-muted">
              Nothing matches “{query}”.
            </p>
          ) : (
            <ul id={listId} role="listbox" aria-label="Search results">
              {results.map((result, index) => (
                <li key={result.path}>
                  <button
                    type="button"
                    role="option"
                    id={`${listId}-${index}`}
                    tabIndex={-1}
                    aria-selected={index === highlighted}
                    onMouseEnter={() => setHighlighted(index)}
                    onClick={() => go(result)}
                    className={`block w-full px-3 py-2 text-left text-sm ${
                      index === highlighted ? 'bg-surface-sunken text-ink' : 'text-ink-muted'
                    }`}
                  >
                    {result.title}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}

// =============================================================================

/**
 * Match every word, anywhere in the title or the keywords.
 *
 * Deliberately not fuzzy. On a corpus this small a fuzzy match returns half the
 * documentation for a typo, which is worse than returning nothing and letting
 * somebody fix the typo. A title match outranks a keyword match, because
 * somebody typing "webhooks" wants the webhooks page and not every page that
 * mentions one.
 */
export function search(corpus, query, limit = 8) {
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  return corpus
    .map((entry) => {
      const title = entry.title.toLowerCase();
      const haystack = `${title} ${entry.terms.toLowerCase()}`;

      if (!words.every((word) => haystack.includes(word))) return null;

      const inTitle = words.filter((word) => title.includes(word)).length;
      return { ...entry, score: inTitle * 10 + (title.startsWith(words[0]) ? 5 : 0) };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

const slug = (value) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
