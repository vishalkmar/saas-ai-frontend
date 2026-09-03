import { EndpointReference } from '@/components/docs/EndpointReference.jsx';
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

  if (spec.isLoading) return <LoadingState label="Loading the API reference…" />;
  if (spec.isError) return <ErrorState error={spec.error} onRetry={spec.refetch} />;

  const document = spec.data;

  return (
    <DocPage
      title="Core endpoints"
      intro="Generated from this deployment's own schemas, so it cannot be out of date."
    >
      <Callout title="This is the whole public API">
        Everything else under <code>/v1</code> — in particular <code>/v1/tenant</code> and{' '}
        <code>/v1/admin</code> — serves the dashboard, changes whenever a screen changes, and
        carries no compatibility promise. Do not build on it.
      </Callout>

      <p className="text-sm text-ink-muted">
        Base URL <code className="text-ink">{document.servers?.[0]?.url}</code>. Every response is
        wrapped in <code className="text-ink">data</code>; every failure uses the same error
        envelope.
      </p>

      <EndpointReference document={document} />
    </DocPage>
  );
}
