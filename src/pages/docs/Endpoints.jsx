import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { EndpointReference, slug } from '@/components/docs/EndpointReference.jsx';
import { Callout, DocPage } from '@/components/docs/DocPage.jsx';
import { ErrorState, LoadingState } from '@/components/ui/states.jsx';
import { useOpenApi } from '@/lib/api/docs.js';

/**
 * The endpoint reference (module 27.03).
 *
 * Nothing on this page is written by hand. It renders `/v1/openapi.json`, which
 * the server generates from the same Zod schemas it validates requests with —
 * so the bounds, the defaults, the status codes and the response shapes are the
 * ones actually enforced by the deployment you are reading this on.
 */
export function Endpoints() {
  const spec = useOpenApi();
  const [filter, setFilter] = useState('');
  const { hash } = useLocation();
  useEffect(() => {
    if (hash) setFilter('');
  }, [hash]);

  if (spec.isLoading) return <LoadingState label="Loading the API reference…" />;
  if (spec.isError) return <ErrorState error={spec.error} onRetry={spec.refetch} />;

  const document = spec.data;
  const operations = Object.entries(document.paths ?? {}).flatMap(([path, methods]) =>
    Object.entries(methods)
      .filter(([method]) => /^(get|post|put|patch|delete|head|options)$/.test(method))
      .map(([method, operation]) => ({ path, method, operation })),
  );
  const matches = operations.filter(({ path, method, operation }) =>
    `${method} ${path} ${operation.summary} ${operation.tags?.join(' ')}`
      .toLowerCase()
      .includes(filter.toLowerCase().trim()),
  );
  const filtered = {
    ...document,
    paths: Object.fromEntries(
      [...new Set(matches.map(({ path }) => path))].map((path) => [
        path,
        Object.fromEntries(
          matches.filter((entry) => entry.path === path).map(({ method, operation }) => [method, operation]),
        ),
      ]),
    ),
  };

  return (
    <DocPage
      title="Core endpoints"
      intro="Request schemas come from this deployment’s validators. Expand an operation to inspect fields, nested response schemas and examples."
      sections={operations.map(({ path, method }) => ({
        id: slug(`${method}-${path}`),
        title: `${method.toUpperCase()} ${path}`,
      }))}
    >
      <Callout title="This is the whole public API">
        Everything else under <code>/v1</code> — in particular <code>/v1/tenant</code> and{' '}
        <code>/v1/admin</code> — serves the dashboard, changes whenever a screen changes, and carries no
        compatibility promise. Do not build on it.
      </Callout>

      <p className="text-sm text-ink-muted">
        Base URL <code className="text-ink">{document.servers?.[0]?.url}</code>. Successful JSON is wrapped in{' '}
        <code className="text-ink">data</code>; every failure uses the same error envelope.
      </p>
      <p className="text-sm text-ink-muted">
        Streaming uses SSE frames instead of a JSON envelope. Example IDs and answers are illustrative:
        replace IDs with resources your key can access.{' '}
        <a className="text-link underline" href="/v1/openapi.json" download="openapi.json">
          Download OpenAPI JSON
        </a>
      </p>
      <label className="block text-sm text-ink">
        Filter endpoints
        <input
          type="search"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          placeholder="Method, path or operation…"
          className="mt-2 block w-full rounded-lg border border-line-strong bg-surface-raised px-3 py-2"
        />
      </label>
      <p role="status" className="text-xs text-ink-muted">
        {matches.length} of {operations.length} operations
      </p>

      <EndpointReference document={filtered} />
    </DocPage>
  );
}
