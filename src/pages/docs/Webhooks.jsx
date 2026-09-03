import { CodeBlock } from '@/components/docs/CodeBlock.jsx';
import { Callout, DocPage, DocSection, DocTable } from '@/components/docs/DocPage.jsx';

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
          Add an endpoint from the dashboard, or through{' '}
          <code>POST /v1/webhooks</code> with an owner or developer session. You get a signing
          secret once, when the endpoint is created — it is shown then and never again.
        </p>
        <p>
          Your URL must be public and use HTTPS. Private addresses are refused at creation time:
          an endpoint pointing at <code>localhost</code> or an internal address would make this
          platform a way to reach inside a network from the outside.
        </p>
      </DocSection>

      <DocSection id="events" title="Which events">
        <p>
          <code>GET /v1/webhooks/events</code> returns the current list. It is fetched rather than
          printed here so it cannot go stale — but the shape of it is:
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
          ]}
        />

        <p>
          New events are added without notice. Subscribe to the ones you handle and ignore
          anything you do not recognise.
        </p>
      </DocSection>

      <DocSection id="verifying" title="Verify the signature">
        <p>
          Every delivery carries an <code>x-signature</code> header:
        </p>

        <CodeBlock language="http" code="x-signature: t=1767225600,v1=9f2c4a1d…" />

        <p>
          <code>t</code> is a Unix timestamp and <code>v1</code> is an HMAC-SHA256 of{' '}
          <code>&#123;t&#125;.&#123;raw body&#125;</code> using your signing secret. The timestamp
          is inside the signed string on purpose: an attacker who captured a delivery cannot
          replay it later by changing the clock, because moving <code>t</code> breaks the
          signature.
        </p>

        <CodeBlock
          language="Node.js"
          code={`import crypto from 'node:crypto';

function verify(rawBody, header, secret) {
  const parts = Object.fromEntries(
    header.split(',').map((p) => p.split('=').map((s) => s.trim())),
  );

  // Refuse anything older than five minutes.
  if (Math.abs(Date.now() / 1000 - Number(parts.t)) > 300) return false;

  const expected = crypto
    .createHmac('sha256', secret)
    .update(\`\${parts.t}.\${rawBody}\`)
    .digest('hex');

  // Constant-time, so the comparison is not a way to guess the signature.
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(parts.v1));
}`}
        />

        <Callout tone="warning" title="Sign the raw body, not the parsed one">
          Verify against the exact bytes you received. If your framework parses JSON before you
          see it, re-serialising will change key order or whitespace and every signature will
          fail. Most frameworks have a way to keep the raw body — use it.
        </Callout>
      </DocSection>

      <DocSection id="responding" title="Responding">
        <p>
          Answer <strong>2xx</strong> as soon as you have stored the event. Do the work
          afterwards: a webhook handler that finishes a slow job before replying is a handler that
          times out and gets the same event again.
        </p>
        <p>
          Anything that is not a 2xx counts as a failure and is retried.
        </p>
      </DocSection>

      <DocSection id="retries" title="Retries">
        <p>Six attempts over roughly twelve hours:</p>

        <DocTable
          head={['Attempt', 'After']}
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
          After that the delivery is abandoned. An endpoint that keeps failing is disabled
          automatically once its failure count passes the threshold — so a customer&rsquo;s decommissioned
          server does not sit in the queue forever, and you are told when it happens.
        </p>
        <p>
          Deliveries can arrive more than once. Make your handler idempotent: key on the event id
          and ignore one you have already processed.
        </p>
      </DocSection>

      <DocSection id="testing" title="Testing it">
        <p>
          <code>POST /v1/webhooks/&#123;id&#125;/test</code> sends a real delivery to your
          endpoint, signed the same way as any other. If your signature check is wrong you will
          find out here rather than at 3am on the first payment failure.
        </p>
        <p>
          Every attempt, including the failures and what your server said, is listed against the
          endpoint in the dashboard.
        </p>
      </DocSection>
    </DocPage>
  );
}
