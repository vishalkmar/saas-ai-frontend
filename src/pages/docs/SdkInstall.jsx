import { Link } from 'react-router-dom';

import { CodeTabs } from '@/components/docs/CodeBlock.jsx';
import { Callout, DocPage, DocSection, DocTable } from '@/components/docs/DocPage.jsx';
import { CONTINUING, ERRORS, QUICKSTART, STREAMING } from '@/config/docs-samples.js';

/**
 * SDK install and usage (module 27.02).
 *
 * Everything on this page comes from `docs-samples.js`, and a test asserts that
 * every method named in those samples exists on the shipped SDKs. That check
 * exists because this page's predecessor documented a method that was never
 * built.
 */
export function SdkInstall() {
  return (
    <DocPage
      title="SDK install"
      intro="Official clients for Node, Python and PHP. None of them has a dependency."
    >
      <Callout title="Not yet on the registries">
        The packages are written and tested but have not been published to npm, PyPI or Packagist
        yet. Until they are, use the REST API directly — the <code>curl</code> tab on each example
        shows exactly what the SDKs send.
      </Callout>

      <DocSection id="why-no-deps" title="No dependencies, on purpose">
        <p>
          Node uses the built-in <code>fetch</code>, Python the standard library, PHP cURL. A
          dependency in an SDK becomes a dependency in your tree, with its own advisories and its
          own upgrade pressure — in exchange for nothing these clients cannot do themselves.
        </p>

        <DocTable
          head={['SDK', 'Package', 'Requires']}
          rows={[
            ['Node.js', <code key="n">@agentsaas/sdk</code>, 'Node 18 or later'],
            ['Python', <code key="p">agentsaas</code>, 'Python 3.9 or later'],
            ['PHP', <code key="h">agentsaas/sdk</code>, 'PHP 8.0, ext-curl'],
          ]}
        />
      </DocSection>

      <DocSection id="other-languages" title="Java, Go, C#, Ruby and everything else">
        <p>
          The SDKs are for Node.js, Python and PHP. Every other language talks to the API
          directly: it is JSON over HTTPS with a bearer key, and the standard library of any
          language is enough. Every sample on these pages has a Java, Go, C# and Ruby version, and
          every endpoint in the{' '}
          <Link to="/docs/endpoints" className="text-brand-600 underline">
            reference
          </Link>{' '}
          has a request in all eight languages and an example of every response it can send.
        </p>
        <p>Pick a language once; every sample in the portal follows it.</p>
      </DocSection>

      <DocSection id="install" title="Install and ask">
        <CodeTabs samples={QUICKSTART} />
      </DocSection>

      <DocSection id="streaming" title="Streaming">
        <p>
          Server-sent events, so there is no websocket and no protocol to reimplement. Events
          arrive as <code>conversation</code> (the thread id), <code>meta</code>, then{' '}
          <code>delta</code> repeatedly — each carries the next piece of the answer in{' '}
          <code>text</code> — then <code>done</code> with the full answer, and{' '}
          <code>saved</code>.
        </p>
        <p>
          A failure part-way through arrives as an <code>error</code> event, because by then the
          200 has already been sent — each SDK raises it as an ordinary error so you have one
          error path rather than two.
        </p>
        <CodeTabs samples={STREAMING} />
      </DocSection>

      <DocSection id="threads" title="Continuing a conversation">
        <p>
          Pass <code>externalId</code> and the platform will find the same thread again. It is
          meant to be your own id — a ticket number, a session — so you do not have to store ours
          alongside it.
        </p>
        <CodeTabs samples={CONTINUING} />
      </DocSection>

      <DocSection id="errors" title="Errors">
        <p>
          Every SDK throws on a <code>4xx</code> or <code>5xx</code> and carries the platform&rsquo;s
          own <code>code</code>. Branch on that, never on the message — messages are written for
          people and get reworded.
        </p>
        <p>
          <code>429</code> and <code>5xx</code> are retried automatically with backoff. A network
          failure is <strong>not</strong> retried: that request may have arrived, and asking again
          could mean two answers and two charges for one question.
        </p>
        <CodeTabs samples={ERRORS} />
      </DocSection>
    </DocPage>
  );
}
