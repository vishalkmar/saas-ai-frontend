import { CodeBlock } from '@/components/docs/CodeBlock.jsx';
import { Callout, DocPage, DocSection, DocTable } from '@/components/docs/DocPage.jsx';

/**
 * Authentication (module 27.02).
 *
 * The page is organised around the three mistakes people actually make:
 * putting a server key in a browser, building on a dashboard session, and
 * issuing one key with every scope for everything.
 */
export function Authentication() {
  return (
    <DocPage
      title="Authentication"
      intro="An API key, sent as a bearer token. Which key, and what it may do, is the whole of it."
    >
      <DocSection id="sending" title="Sending your key">
        <CodeBlock
          language="http"
          code={`GET /v1/me HTTP/1.1
Host: api.yourdomain.com
Authorization: Bearer sk_live_…`}
        />
        <p>
          <code>GET /v1/me</code> needs no scope and answers four questions at once: is this key valid, which
          workspace is it in, what may it do, and what is its rate limit. It is the first call to make, and
          the one to make when something is wrong.
        </p>
      </DocSection>

      <DocSection id="kinds" title="Three kinds of key">
        <DocTable
          head={['Prefix', 'What it is for', 'Where it belongs']}
          rows={[
            [<code key="l">sk_live_</code>, 'Your production integration.', 'Your server. Never a browser.'],
            [
              <code key="t">sk_test_</code>,
              'Simulated chat; all other permitted endpoints use real workspace data.',
              'Your server.',
            ],
            [
              <code key="w">pk_web_</code>,
              'The chat widget on your own website.',
              'Your page source — it is public by design.',
            ],
          ]}
        />

        <p>
          A widget key is the one credential here that is meant to be readable by anybody. What protects it is
          not secrecy but the <strong>domain lock</strong>: it only works from the websites you registered,
          and a browser cannot forge the <code>Origin</code> header the check reads. It is restricted to{' '}
          <code>chat</code> and can do nothing else.
        </p>
      </DocSection>

      <DocSection id="scopes" title="Scopes">
        <p>
          A key carries scopes; a person carries a role. Give a key the least it needs — a call outside its
          scopes is a <code>403</code>, which is the point.
        </p>

        <DocTable
          head={['Scope', 'Lets the key']}
          rows={[
            [<code key="c">chat</code>, 'Ask questions, and close conversations.'],
            [<code key="r">read</code>, 'List agents, and read transcripts.'],
            [
              <code key="t">train</code>,
              'List, add and delete documents. A key with this can erase your knowledge base, including with a test key.',
            ],
            [<code key="p">reports</code>, 'Read usage figures.'],
          ]}
        />

        <p>
          You can also tie a key to a single agent. A leak then reaches only that agent — and the key is
          refused, rather than silently answering from the wrong one, if it ever names another.
        </p>
      </DocSection>

      <DocSection id="sessions" title="A dashboard session is not an API key">
        <p>
          The token your browser holds while you are signed in to the dashboard is <strong>rejected</strong>{' '}
          on these endpoints, deliberately.
        </p>
        <p>
          A session belongs to a person at a screen and expires accordingly. An integration built on one works
          in testing, works for a few hours in production, and then produces an outage nobody can explain.
          Refusing it up front is the kinder failure.
        </p>
      </DocSection>

      <Callout tone="warning" title="Keep server keys on your server">
        Anything in a browser is public: view-source, devtools, a bundled JavaScript file. If you need your
        agent on your website, use the widget — it is built for exactly that and is domain-locked.
      </Callout>

      <DocSection id="rotation" title="If a key leaks">
        <p>
          Revoke it in <strong>API Keys &amp; SDK</strong>. It stops working immediately, including for
          subsequent authentication checks. Revocation does not cancel a request already authorized and
          running; investigate recent usage if the key was exposed.
        </p>
        <p>
          For planned rotation, issue the replacement first, deploy it, then revoke the old one — otherwise
          there is a window where your integration is down. Only a hash of each key is stored, so a key that
          has been lost rather than leaked cannot be recovered either; it has to be replaced the same way.
        </p>
        <p>
          If a key is actively compromised, revoke it immediately and then restore service with a replacement.
          For a lost key, create a replacement: the original secret cannot be recovered. Use{' '}
          <code>GET /me</code> to inspect expiry and binding without needing an extra scope.
        </p>
      </DocSection>
    </DocPage>
  );
}
