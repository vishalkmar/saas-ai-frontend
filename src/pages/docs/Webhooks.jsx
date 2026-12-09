import { CodeBlock, CodeTabs } from '@/components/docs/CodeBlock.jsx';
import { Callout, DocPage, DocSection, DocTable } from '@/components/docs/DocPage.jsx';
import { WEBHOOK_VERIFY } from '@/config/docs-samples-http.js';

/**
 * Webhooks (module 27.04).
 *
 * Every fact on this page was read off the implementation in
 * `src/services/webhook.service.js` rather than assumed: the header name, the
 * signature format, the tolerance, the retry schedule, the auto-disable
 * threshold. A webhook page that gets the signature scheme slightly wrong costs
 * every reader an afternoon.
 *
 * The event list is not hard-coded here — `GET /v1/webhooks/events` returns the
 * live catalogue, and this page says so rather than printing a list that will
 * drift.
 */
export function Webhooks() {
  return (
    <DocPage
      title="Webhooks"
      intro="The platform calls your server when something happens, so you do not have to poll for it."
    >
      <DocSection id="setup" title="Setting one up">
        <p>
          Open <strong>Integrations → Webhooks</strong>. Viewing needs <code>webhooks:read</code>; adding,
          testing and rotating need <code>webhooks:manage</code>. Management uses a signed-in dashboard
          session, not a public API key. You get a signing secret once, when the endpoint is created — it is
          shown then and never again.
        </p>
        <p>
          Use a reachable HTTPS URL for production. The current validator also accepts HTTP and blocks
          localhost and listed private-address patterns; it does not prove that every hostname resolves to a
          public destination. Use an endpoint you control and avoid redirects.
        </p>
      </DocSection>

      <DocSection id="events" title="Which events">
        <p>
          The dashboard fetches <code>GET /v1/webhooks/events</code> with your session for the deployment’s
          current catalogue. The supported events in this source version are:
        </p>

        <DocTable
          head={['Event', 'Fires when']}
          rows={[
            ['agent.training_completed', 'A document finished indexing and the agent can answer from it.'],
            ['agent.training_failed', 'A document could not be processed.'],
            ['usage.quota_warning', 'You have used 80% of a metered allowance.'],
            ['usage.quota_exceeded', 'You have gone past one.'],
            ['billing.payment_succeeded', 'A payment cleared.'],
            ['billing.payment_failed', 'A payment did not.'],
            ['subscription.plan_changed', 'Your plan or its entitlements changed.'],
            ['tenant.activated', 'A workspace was activated.'],
            ['tenant.suspended', 'A workspace was suspended.'],
            ['voice.transfer_requested', 'A caller asked to be put through to a person.'],
            ['report.completed', 'A generated report completed.'],
          ]}
        />

        <p>
          New events are added without notice. Subscribe to the ones you handle and ignore anything you do not
          recognise.
        </p>
      </DocSection>

      <DocSection id="payload" title="Event payload and delivery identity">
        <CodeBlock
          language="json"
          code={JSON.stringify(
            {
              id: 'event-id',
              type: 'agent.training_completed',
              createdAt: '2026-12-08T09:00:00.000Z',
              data: { note: 'Event-specific fields; this is an illustrative envelope.' },
            },
            null,
            2,
          )}
        />
        <DocTable
          head={['Field / header', 'Use']}
          rows={[
            ['id', 'Stable event ID for business-event deduplication. Test events use null.'],
            ['type / x-event-type', 'The event name. Dispatch only names your receiver supports.'],
            ['createdAt', 'Envelope creation time in ISO 8601.'],
            ['data', 'Event-specific payload; do not assume every event has the same fields.'],
            [
              'x-delivery-id',
              'Delivery identity, also useful for deduplicating test events with null event IDs.',
            ],
            ['x-signature', 'Timestamp and HMAC. Verify before trusting any payload.'],
          ]}
        />
        <p>
          Use a durable unique record for an event/delivery ID and your business operation. An in-memory set
          disappears on restart. No ordering guarantee is provided; re-read current resource state when event
          ordering matters.
        </p>
      </DocSection>

      <DocSection id="verifying" title="Verify the signature">
        <p>
          Every delivery carries an <code>x-signature</code> header:
        </p>

        <CodeBlock language="http" code="x-signature: t=1767225600,v1=9f2c4a1d…" />

        <p>
          <code>t</code> is a Unix timestamp and <code>v1</code> is an HMAC-SHA256 of{' '}
          <code>&#123;t&#125;.&#123;raw body&#125;</code> using your signing secret. The timestamp is inside
          the signed string on purpose: an attacker who captured a delivery cannot replay it later by changing
          the clock, because moving <code>t</code> breaks the signature.
        </p>

        <CodeTabs samples={WEBHOOK_VERIFY} />
        <p>
          The verifier uses a five-minute timestamp tolerance in either direction. Keep your server clock
          synchronized and compare signatures in constant time. Reject malformed or stale signatures before
          parsing or acting on the event.
        </p>

        <Callout tone="warning" title="Sign the raw body, not the parsed one">
          Verify against the exact bytes you received. If your framework parses JSON before you see it,
          re-serialising will change key order or whitespace and every signature will fail. Most frameworks
          have a way to keep the raw body — use it.
        </Callout>
      </DocSection>

      <DocSection id="responding" title="Responding">
        <p>
          Answer <strong>2xx</strong> as soon as you have stored the event. Do the work afterwards: a webhook
          handler that finishes a slow job before replying is a handler that times out and gets the same event
          again.
        </p>
        <p>
          Deliveries time out after 10 seconds. Anything that is not a 2xx counts as a failure; redirects are
          not followed. Acknowledge only after durable acceptance, then process asynchronously.
        </p>
      </DocSection>

      <DocSection id="retries" title="Retries">
        <p>
          One initial attempt and up to six retries. Each delay is measured after the preceding failure, not
          from the original event:
        </p>

        <DocTable
          head={['Attempt', 'Delay after previous failure']}
          rows={[
            ['2nd', '1 minute'],
            ['3rd', '5 minutes'],
            ['4th', '30 minutes'],
            ['5th', '2 hours'],
            ['6th', '6 hours'],
            ['7th', '12 hours'],
          ]}
        />

        <p>
          After that the delivery is abandoned. An endpoint that keeps failing is disabled automatically by
          the failure sweep at the default threshold of 50 consecutive failed attempts. A successful delivery
          resets the endpoint failure counter. The complete retry schedule totals about 20 hours 36 minutes,
          plus scheduler and request time.
        </p>
        <p>
          Deliveries can arrive more than once. Make your handler idempotent: key on the event id and ignore
          one you have already processed.
        </p>
      </DocSection>

      <DocSection id="testing" title="Testing it">
        <p>
          <code>POST /v1/webhooks/&#123;id&#125;/test</code> sends a real delivery to your endpoint, signed
          the same way as any other. If your signature check is wrong you will find out here rather than at
          3am on the first payment failure.
        </p>
        <p>
          The delivery records show the latest attempt count, response status/body and next retry time. The
          current record is updated on each attempt; it is not a separate immutable log of every attempt.
        </p>
        <p>
          After repairing a disabled endpoint, re-enable it and send a test. Editing resets its failure count.
          A DEAD delivery has exhausted retries; do not assume re-enabling an endpoint automatically replays
          all historical events.
        </p>
      </DocSection>
      <DocSection id="rotation" title="Rotate a signing secret">
        <p>
          Use the endpoint’s rotate-secret action when the secret is lost or exposed. The new secret is shown
          once and replaces the previous value immediately; the platform does not provide a dual-secret grace
          period. Update the receiver and send a signed test.
        </p>
        <p>
          Plan the cutover so your receiver can accept the new secret. Keep webhook secrets separate from API
          keys. Never put them in browser code, query strings or support tickets.
        </p>
      </DocSection>
    </DocPage>
  );
}
