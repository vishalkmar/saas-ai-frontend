import { CodeBlock } from '@/components/docs/CodeBlock.jsx';
import { Callout, DocPage, DocSection, DocTable } from '@/components/docs/DocPage.jsx';

/**
 * Rate limits and errors (module 27.04).
 *
 * The page an integration author reads once, at the point where something has
 * already gone wrong. So it leads with the two decisions they need to make —
 * what to retry, and what to branch on — rather than with a taxonomy.
 */
export function Limits() {
  return (
    <DocPage
      title="Rate limits & errors"
      intro="What every failure looks like, which ones are worth retrying, and which are not."
    >
      <DocSection id="envelope" title="Every failure has the same shape">
        <CodeBlock
          language="json"
          code={`{
  "error": {
    "code": "FORBIDDEN",
    "message": "This API key does not have the \\"read\\" scope.",
    "details": null,
    "requestId": "8f3c2a1d-…"
  }
}`}
        />

        <p>
          <code>details</code> and <code>requestId</code> are always present, even when null, so you can read
          them without checking first.
        </p>

        <Callout title="Branch on code, never on message">
          <code>code</code> is machine-readable and stable. <code>message</code> is written for a person and
          gets reworded — an integration that matched on its text would break silently on an improvement to
          the wording.
        </Callout>

        <p>
          <strong>
            Quote <code>requestId</code> when you report a problem.
          </strong>{' '}
          It is in our logs against that exact request, which is the difference between &ldquo;it sometimes
          fails&rdquo; and something somebody can look up.
        </p>
      </DocSection>

      <DocSection id="statuses" title="Status codes">
        <DocTable
          head={['Code', 'Means', 'Retry?']}
          rows={[
            ['200', 'Fine.', '—'],
            ['202', 'Accepted, not finished. A document is queued, not yet searchable.', '—'],
            [
              '400',
              'A request was rejected by an upstream HTTP layer.',
              'Inspect the response; fix the request.',
            ],
            ['401', 'No credential, an invalid one, or a session where a key is required.', 'No.'],
            [
              '402',
              'QUOTA_EXCEEDED — the plan’s message allowance for this period is used up.',
              'Not until the next period.',
            ],
            ['403', 'A valid key without the scope, or reaching outside what it is bound to.', 'No.'],
            ['404', 'No such record — or one belonging to somebody else.', 'No.'],
            [
              '422',
              'Invalid JSON or failed field validation. details may list the fields.',
              'No — fix the request.',
            ],
            ['429', 'Rate limited.', 'Yes, after Retry-After.'],
            [
              '5xx',
              'Server or upstream failure; a write may already have had effects.',
              'Reads: bounded backoff. Writes: reconcile first.',
            ],
          ]}
        />

        <p>
          A <code>404</code> for another workspace&rsquo;s record is deliberate. A <code>403</code> would
          confirm the record exists, which is itself a leak.
        </p>
      </DocSection>

      <Callout tone="warning" title="A refusal is a 200, not an error">
        When the agent cannot answer from your documents it returns <code>answered: false</code> with a{' '}
        <code>reason</code>, at status 200. That is the product working. If it were a 4xx, every client would
        throw on a correct refusal, every integration would learn to catch and ignore it, and a real error
        would get swallowed later.
      </Callout>

      <DocSection id="limits" title="Rate limits">
        <p>
          Public API traffic has a per-key, per-minute limit. Read the current configured value instead of
          assuming a fixed allowance after a plan change. <code>GET /v1/me</code> tells you yours.
        </p>
        <p>
          The bucket is the <strong>key</strong>, not the IP. Your whole team behind one office address is not
          sharing one allowance, and a noisy key elsewhere cannot spend your budget.
        </p>

        <CodeBlock
          language="http"
          code={'RateLimit: limit=60, remaining=41, reset=37\nRateLimit-Policy: 60;w=60\nRetry-After: 60'}
        />

        <p>
          These are illustrative draft-7 headers; <code>Retry-After</code> applies when supplied on a
          rate-limit response. A deployment-wide ceiling also applies. On a <code>429</code>, wait for{' '}
          <code>Retry-After</code>. Guessing shorter just spends another request against a window that has not
          reset.
        </p>
      </DocSection>

      <DocSection id="retrying" title="What to retry, and what never to">
        <p>
          Honour <code>Retry-After</code> on 429. Use bounded backoff and jitter for read requests. The
          current SDKs also retry HTTP 5xx by default, including writes; a 5xx is not proof that no side
          effect occurred. Set <code>maxRetries</code> / <code>max_retries</code> to 0 for workflows where a
          duplicate chat or upload is unacceptable, and reconcile first.
        </p>

        <Callout tone="warning" title="Never retry a network failure">
          For a chat or other write, a timeout or a dropped socket means the request may have
          <strong> arrived</strong>. Do not automatically replay it. Retrying can mean two answers, two
          entries in your transcripts, and two charges for one question. Surface it and let a person decide.
        </Callout>
      </DocSection>

      <DocSection id="idempotency" title="Repeating a question safely">
        <p>
          Pass your own <code>externalId</code> and repeated questions land in the same conversation rather
          than creating a new one each time. It does not de-duplicate the question itself — it makes the
          thread findable, which is what you need when a retry did go through.
        </p>
      </DocSection>
    </DocPage>
  );
}
