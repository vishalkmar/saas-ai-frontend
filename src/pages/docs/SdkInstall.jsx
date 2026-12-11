import { Link } from 'react-router-dom';

import { CodeBlock, CodeTabs } from '@/components/docs/CodeBlock.jsx';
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
        Registry publication is pending. Install the supplied source using the instructions below or use the
        HTTP examples in the API reference.
      </Callout>

      <DocSection id="why-no-deps" title="No dependencies, on purpose">
        <p>
          Node uses the built-in <code>fetch</code>, Python the standard library, PHP cURL. A dependency in an
          SDK becomes a dependency in your tree, with its own advisories and its own upgrade pressure — in
          exchange for nothing these clients cannot do themselves.
        </p>

        <DocTable
          head={['SDK', 'Package', 'Requires']}
          rows={[
            ['Node.js', <code key="n">nexatechinnovationagent</code>, 'Node 18 or later'],
            ['Python', <code key="p">nexatechinnovationagent</code>, 'Python 3.9 or later'],
            ['PHP', <code key="h">nexatechinnovationagent/sdk</code>, 'PHP 8.0, ext-curl'],
          ]}
        />
      </DocSection>

      <DocSection id="local-install" title="Install from the supplied source">
        <p>
          Registry publication is pending. If your deployment team supplied this repository, install from its{' '}
          <code>backend/sdks</code> directory. Otherwise use the HTTP examples; do not depend on an unverified
          registry package with a similar name.
        </p>
        <CodeBlock
          language="shell"
          code={
            '# Run from your application directory; replace the paths.\nnpm install /path/to/saas-system/backend/sdks/node\npython -m pip install /path/to/saas-system/backend/sdks/python\n\n# PHP: register the supplied SDK as a Composer path repository.\ncomposer config repositories.nexatechinnovationagent path /path/to/saas-system/backend/sdks/php\ncomposer require "nexatechinnovationagent/sdk:@dev"'
          }
        />
        <p>
          Node examples use ES modules (<code>.mjs</code> or <code>{'"type": "module"'}</code>). PHP examples
          require Composer’s <code>vendor/autoload.php</code>. Shell examples use Bash syntax; set the
          equivalent environment variables in your own shell.
        </p>
      </DocSection>

      <DocSection id="configuration" title="Configure the client explicitly">
        <DocTable
          head={['Setting', 'Node.js', 'Python / PHP', 'Default']}
          rows={[
            ['API key', 'apiKey', 'api_key / constructor argument', 'Required'],
            ['Base URL', 'baseUrl', 'base_url', 'Placeholder URL: override with your deployment’s /v1 URL'],
            ['Request timeout', 'timeoutMs', 'timeout', '60,000 ms / 60 seconds'],
            ['Retries', 'maxRetries', 'max_retries', '2 retries for HTTP 429 and 5xx'],
          ]}
        />
        <p>
          SDK methods unwrap successful JSON: use <code>result.answer</code>, not{' '}
          <code>result.data.answer</code>. Raw HTTP uses <code>data</code>. Streaming returns events rather
          than an unwrapped REST answer.
        </p>
        <p>
          For writes where duplicates are unacceptable, disable automatic retries and reconcile uncertain
          results. A 5xx can happen after side effects. The SDK defaults are behaviour to account for, not an
          idempotency guarantee.
        </p>
      </DocSection>

      <DocSection id="methods" title="SDK method reference">
        <DocTable
          head={['Operation', 'Node.js / PHP', 'Python', 'Scope']}
          rows={[
            ['Inspect credential', 'me()', 'me()', 'None'],
            ['Ask', 'ask(question, options)', 'ask(question, **options)', 'chat'],
            ['Stream', 'stream(question, …)', 'stream(question, **options)', 'chat'],
            ['List agents', 'agents()', 'agents()', 'read'],
            ['List threads', 'conversations(options)', 'conversations(**options)', 'read'],
            ['Read thread', 'conversation(id)', 'conversation(id)', 'read'],
            ['Close thread', 'closeConversation(id)', 'close_conversation(id)', 'chat'],
            ['List documents', 'documents(options)', 'documents(**options)', 'train'],
            [
              'Add text',
              'Node: addDocument({title, content, agentId}); PHP: addDocument(title, content, agentId)',
              'add_document(title, content, agent_id=None)',
              'train',
            ],
            [
              'Add website',
              'Node: addWebsite({url, …}); PHP: addWebsite(url, options)',
              'add_website(url, **options)',
              'train',
            ],
            ['Delete source', 'deleteDocument(id)', 'delete_document(id)', 'train'],
            ['Usage', 'usage()', 'usage()', 'reports'],
          ]}
        />
        <p>
          PHP options are associative arrays; its stream method takes a callback. Node streams are async
          iterables and Python streams are iterators. See the examples below for the exact calling style. No
          client method creates agents, publishes bots or generates dashboard reports.
        </p>
        <Callout tone="warning" title="Current PHP close-conversation limitation">
          The supplied PHP client encodes its empty close body as an array. The public endpoint requires an
          empty object. Use the{' '}
          <Link className="text-link underline" to="/docs/endpoints#post-conversations-id-close">
            direct HTTP example
          </Link>{' '}
          for this operation until the SDK is updated.
        </Callout>
      </DocSection>

      <DocSection id="other-languages" title="Java, Go, C#, Ruby and everything else">
        <p>
          The SDKs are for Node.js, Python and PHP. Every other language talks to the API directly: it is JSON
          over HTTPS with a bearer key. Every sample on these pages has a Java, Go, C# and Ruby version, and
          every endpoint in the{' '}
          <Link to="/docs/endpoints" className="text-link underline">
            reference
          </Link>{' '}
          has a request in all eight languages and an example of every response it can send.
        </p>
        <p>Pick a language once; every sample in the portal follows it.</p>
        <p>
          The guide examples below are focused excerpts: SDK snippets reuse the configured client; HTTP
          snippets reuse their imports, request setup and response variables. Put Java statements inside a
          method (or use JShell), and Go statements inside your application function with the named standard
          packages imported. Java guide snippets that parse JSON use Jackson and need{' '}
          <code>com.fasterxml.jackson.databind.ObjectMapper</code>. For complete request programs, use the
          endpoint reference. Replace example API hosts and resource IDs before running anything.
        </p>
      </DocSection>

      <DocSection id="install" title="Install and ask">
        <CodeTabs samples={QUICKSTART} />
      </DocSection>

      <DocSection id="streaming" title="Streaming">
        <p>
          Server-sent events, so there is no websocket and no protocol to reimplement. Events arrive as{' '}
          <code>conversation</code> (the thread id), <code>meta</code>, then <code>delta</code> repeatedly —
          each carries the next piece of the answer in <code>text</code> — then <code>done</code> with the
          full answer, and <code>saved</code>.
        </p>
        <p>
          That is the normal persisted live lifecycle. Test keys emit only <code>meta</code>,{' '}
          <code>delta</code> and <code>done</code>. The live <code>done.result</code> is the pipeline result;
          conversation and saved-message IDs arrive separately. See the{' '}
          <Link className="text-link underline" to="/docs/streaming">
            stream event reference
          </Link>
          .
        </p>
        <p>
          A failure part-way through arrives as an <code>error</code> event, because by then the 200 has
          already been sent — each SDK raises it as an ordinary error so you have one error path rather than
          two.
        </p>
        <CodeTabs samples={STREAMING} />
      </DocSection>

      <DocSection id="threads" title="Continuing a conversation">
        <p>
          Pass the same <code>externalId</code> on the first and subsequent turns. Its lookup boundary is the
          workspace and channel: namespace it with your agent and customer identifiers. It is a thread
          identifier, not a message deduplication key. The ticket values in these snippets are illustrative;
          see the{' '}
          <Link className="text-link underline" to="/docs/conversations">
            conversation guide
          </Link>
          .
        </p>
        <CodeTabs samples={CONTINUING} />
      </DocSection>

      <DocSection id="errors" title="Errors">
        <p>
          Every SDK throws on a <code>4xx</code> or <code>5xx</code> and carries the platform&rsquo;s own{' '}
          <code>code</code>. Branch on that, never on the message — messages are written for people and get
          reworded.
        </p>
        <p>
          <code>429</code> and <code>5xx</code> are retried automatically with backoff unless you disable
          retries. A network failure is <strong>not</strong> retried: that request may have arrived, and
          asking again could mean two answers and two charges for one question.
        </p>
        <CodeTabs samples={ERRORS} />
      </DocSection>
    </DocPage>
  );
}
