import { Link } from 'react-router-dom';

import { CodeBlock, CodeTabs } from '@/components/docs/CodeBlock.jsx';
import { Callout, DocPage, DocSection } from '@/components/docs/DocPage.jsx';
import { QUICKSTART } from '@/config/docs-samples.js';

/**
 * Getting started (module 27.02; rewritten 2026-12-07 as a step-by-step path
 * from logging in to a live answer, at the owner's request).
 *
 * Written by hand, unlike the endpoint reference, because a first page has to
 * make choices a generator cannot: what to show first, what to leave out, and
 * which two mistakes to head off before somebody makes them.
 *
 * The samples come from `docs-samples.js`, which is the single place every
 * snippet in this portal lives — a test asserts they use methods the SDKs
 * actually have.
 */
export function DocsHome() {
  return (
    <DocPage
      title="Getting started"
      intro="Put your trained AI agent inside your own product. Official SDKs for Node, Python and PHP; samples for Java, Go, C#, Ruby and curl."
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {[
          [
            '/docs/overview',
            'Understand the platform',
            'Workspaces, agents, channels and the integration choices.',
          ],
          ['/docs/endpoints', 'Build with the API', 'Every public endpoint, field and response.'],
          ['/docs/knowledge', 'Train your agent', 'Documents, websites, approved answers and prompts.'],
          [
            '/docs/widget',
            'Connect your website',
            'Install a widget, configure domains and verify delivery.',
          ],
        ].map(([to, title, detail]) => (
          <Link
            key={to}
            to={to}
            className="rounded-xl border border-line bg-surface-raised p-5 hover:border-brand-500"
          >
            <span className="block text-sm font-semibold text-link">{title} →</span>
            <span className="mt-2 block text-xs leading-relaxed text-ink-muted">{detail}</span>
          </Link>
        ))}
      </div>
      <Callout title="Before your first request">
        You need an active workspace, an agent, API access on your plan and permission to create keys. Use
        your deployment’s API URL including <code>/v1</code>. The SDK packages are not yet published to
        registries; start with curl/HTTP or{' '}
        <Link className="text-link underline" to="/docs/sdks#local-install">
          install the supplied SDK source
        </Link>
        .
      </Callout>
      <DocSection id="steps" title="From zero to a live answer, in five steps">
        <ol className="list-decimal space-y-2 pl-5">
          <li>
            <strong>Log in to your dashboard.</strong> Your workspace is where your agent, its training and
            your keys live.
          </li>
          <li>
            <strong>Create a test key</strong> under <strong>Deploy → API Keys &amp; SDK</strong>. Choose{' '}
            <em>Test</em> as the environment and tick <em>Chat</em>. The key starts with <code>sk_test_</code>{' '}
            and is shown <strong>once</strong> — copy it into your project&apos;s environment (for example{' '}
            <code>AGENT_API_KEY</code> in a <code>.env</code> file).
          </li>
          <li>
            <strong>Make your first HTTP request</strong> or install the supplied SDK source. A test key
            answers instantly with <em>&ldquo;I am working! Your test key reached …&rdquo;</em> — that proves
            the key, the package and your code are wired up, without using AI or your plan&apos;s messages.
          </li>
          <li>
            <strong>Train your agent</strong> in <strong>Training Studio</strong>: upload documents, add web
            pages or teach answers. This is the knowledge the agent answers from.
          </li>
          <li>
            <strong>Create a live key</strong> (<code>sk_live_</code>) and put it in place of the test key —
            in production only. Nothing else in your code changes: the same call now returns real answers from
            your own trained data, with the sources it used.
          </li>
        </ol>
      </DocSection>

      <DocSection id="first-request" title="Make your first call">
        <p>
          This curl example works without installing an SDK. Set the two variables to your own deployment and
          test key; the shell syntax below is for Bash. Keep keys out of source control.
        </p>
        <CodeBlock
          language="shell"
          code={
            'export AGENT_BASE_URL="https://YOUR_API_HOST/v1"\nexport AGENT_API_KEY="YOUR_TEST_KEY"\ncurl --fail-with-body "$AGENT_BASE_URL/chat" \\\n  -H "Authorization: Bearer $AGENT_API_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d \'{"question":"What is your returns policy?"}\''
          }
        />
        <p>
          The language tabs below include SDK usage. Registry install commands apply after publication; use
          the source installation steps today. Set <code>AGENT_BASE_URL</code> explicitly.
        </p>
        <CodeTabs samples={QUICKSTART} />
        <p>
          The answer object is the same for both kinds of key: <code>answer</code>, <code>answered</code>,{' '}
          <code>reason</code>, <code>conversationId</code>, <code>messageId</code>, <code>citations</code>,{' '}
          <code>usage</code> — plus <code>testMode</code>, which is <code>true</code> only when a test key
          replied.
        </p>
      </DocSection>

      <DocSection id="test-keys" title="Test and live keys">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">What each kind of key does</caption>
            <thead className="border-b border-line text-xs uppercase tracking-wide text-ink-muted">
              <tr>
                <th scope="col" className="py-2 pr-4" />
                <th scope="col" className="py-2 pr-4">
                  Test — <code>sk_test_</code>
                </th>
                <th scope="col" className="py-2">
                  Live — <code>sk_live_</code>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              <tr>
                <th scope="row" className="py-2 pr-4 font-medium">
                  Chat reply
                </th>
                <td className="py-2 pr-4">A fixed &ldquo;I am working&rdquo; message</td>
                <td className="py-2">A real answer from your trained data, with sources</td>
              </tr>
              <tr>
                <th scope="row" className="py-2 pr-4 font-medium">
                  AI call and plan usage
                </th>
                <td className="py-2 pr-4">None</td>
                <td className="py-2">Counted against your plan</td>
              </tr>
              <tr>
                <th scope="row" className="py-2 pr-4 font-medium">
                  Saved to your transcripts
                </th>
                <td className="py-2 pr-4">No</td>
                <td className="py-2">Yes</td>
              </tr>
              <tr>
                <th scope="row" className="py-2 pr-4 font-medium">
                  Use it in
                </th>
                <td className="py-2 pr-4">Simulated chat in development and CI</td>
                <td className="py-2">Production</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p>
          Every other endpoint — reading agents, training, usage — behaves the same for both. Both keys belong
          on your <strong>server</strong>. Anything you put in a browser is public — for a chat bubble on your
          own website, use the{' '}
          <Link to="/docs/authentication" className="text-link underline">
            widget key
          </Link>{' '}
          instead, which is domain-locked and safe to publish.
        </p>
        <Callout tone="warning" title="Test keys are not isolated workspaces">
          Only chat is simulated. A test key with train scope can add or delete real knowledge. Reads return
          real workspace data. Use a separate workspace for destructive tests.
        </Callout>
      </DocSection>

      <DocSection id="refusals" title="A refusal is not an error">
        <p>
          When the agent cannot find an answer in your documents, it says so rather than guessing. That comes
          back as a <strong>200</strong> with <code>answered: false</code> and a <code>reason</code> — not as
          an exception, and not as a 4xx.
        </p>
        <p>
          This is deliberate and it matters: if a refusal threw, every integration would learn to catch and
          ignore it, and that is how a real error gets swallowed six months later. Check <code>answered</code>{' '}
          and decide what your product should do — hand off to a person, show a fallback, log it as a gap in
          your documents.
        </p>
      </DocSection>

      <Callout title="No account yet?">
        Keys are issued from your dashboard. There is no self-serve signup here — if your workspace is not
        active yet, your onboarding contact can arrange it.
      </Callout>

      <DocSection id="next" title="Where to go next">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <Link to="/docs/sdks" className="text-link underline">
              SDK install
            </Link>{' '}
            — every language, streaming, conversations and error handling.
          </li>
          <li>
            <Link to="/docs/authentication" className="text-link underline">
              Authentication
            </Link>{' '}
            — keys, scopes, and what each one allows.
          </li>
          <li>
            <Link to="/docs/endpoints" className="text-link underline">
              Core endpoints
            </Link>{' '}
            — every endpoint, generated from the running API.
          </li>
          <li>
            <Link to="/docs/training" className="text-link underline">
              Training API
            </Link>{' '}
            — adding and removing what the agent knows, from code.
          </li>
          <li>
            <Link to="/docs/limits" className="text-link underline">
              Rate limits &amp; errors
            </Link>{' '}
            — what to retry, and what not to.
          </li>
        </ul>
      </DocSection>
    </DocPage>
  );
}
