import { Link } from 'react-router-dom';

import { CodeTabs } from '@/components/docs/CodeBlock.jsx';
import { Callout, DocPage, DocSection } from '@/components/docs/DocPage.jsx';
import { QUICKSTART } from '@/config/docs-samples.js';

/**
 * Getting started (module 27.02).
 *
 * Written by hand, unlike the endpoint reference, because a first page has to
 * make choices a generator cannot: what to show first, what to leave out, and
 * which two mistakes to head off before somebody makes them.
 *
 * The samples come from `docs-samples.js`, which is the single place every
 * snippet in this portal lives — a test asserts they use methods the SDKs
 * actually have, because the previous version of this page documented a
 * `client.chat()` that was never shipped.
 */
export function DocsHome() {
  return (
    <DocPage
      title="Getting started"
      intro="Your trained agent over a REST API. Official SDKs for Node, Python and PHP; samples in Java, Go, C#, Ruby and curl too."
    >
      <Callout title="You need a key first">
        Keys are issued from <strong>API Keys &amp; SDK</strong> in your dashboard. There is no
        self-serve signup here — if your workspace is not active yet, your onboarding contact can
        arrange it.
      </Callout>

      <DocSection id="first-request" title="Your first request">
        <p>
          One call. The agent answers from the documents you have trained it on, and tells you
          which ones it used.
        </p>
        <CodeTabs samples={QUICKSTART} />
      </DocSection>

      <DocSection id="refusals" title="A refusal is not an error">
        <p>
          When the agent cannot find an answer in your documents, it says so rather than guessing.
          That comes back as a <strong>200</strong> with <code>answered: false</code> and a{' '}
          <code>reason</code> — not as an exception, and not as a 4xx.
        </p>
        <p>
          This is deliberate and it matters: if a refusal threw, every integration would learn to
          catch and ignore it, and that is how a real error gets swallowed six months later. Check{' '}
          <code>answered</code> and decide what your product should do — hand off to a person, show
          a fallback, log it as a gap in your documents.
        </p>
      </DocSection>

      <DocSection id="test-keys" title="Test and live keys">
        <p>
          A <code>sk_test_</code> key behaves exactly like a live one and hits the same endpoints.
          Use it in your non-production environment so a staging deploy cannot fill your real
          transcripts.
        </p>
        <p>
          Both belong on your server. Anything you put in a browser is public — for a chat bubble
          on your own website, use the{' '}
          <Link to="/docs/authentication" className="text-brand-600 underline">
            widget key
          </Link>{' '}
          instead, which is domain-locked and safe to publish.
        </p>
      </DocSection>

      <DocSection id="next" title="Where to go next">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <Link to="/docs/authentication" className="text-brand-600 underline">
              Authentication
            </Link>{' '}
            — keys, scopes, and what each one allows.
          </li>
          <li>
            <Link to="/docs/endpoints" className="text-brand-600 underline">
              Core endpoints
            </Link>{' '}
            — every endpoint, generated from the running API.
          </li>
          <li>
            <Link to="/docs/training" className="text-brand-600 underline">
              Training API
            </Link>{' '}
            — adding and removing what the agent knows.
          </li>
          <li>
            <Link to="/docs/limits" className="text-brand-600 underline">
              Rate limits &amp; errors
            </Link>{' '}
            — what to retry, and what not to.
          </li>
        </ul>
      </DocSection>
    </DocPage>
  );
}
