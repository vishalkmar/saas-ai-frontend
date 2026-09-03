import { CodeTabs } from '@/components/docs/CodeBlock.jsx';
import { Callout, DocPage, DocSection, DocTable } from '@/components/docs/DocPage.jsx';
import { TRAINING } from '@/config/docs-samples.js';

/**
 * The Training API (module 27.04).
 *
 * The one thing this page has to land is that adding a document is
 * **asynchronous**. Somebody who adds a document and immediately asks about it
 * gets a refusal, concludes the product does not work, and files a bug. So the
 * 202, the statuses and the polling loop are the first three sections.
 */
export function Training() {
  return (
    <DocPage
      title="Training API"
      intro="Adding, listing and removing what your agent knows. Requires the train scope."
    >
      <Callout tone="warning" title="Adding is not instant">
        <code>POST /documents</code> answers <strong>202</strong>, not 201. The document has been
        accepted; it is not yet searchable. Parsing, chunking and embedding happen afterwards, and
        a question asked in between will honestly say it does not know.
      </Callout>

      <DocSection id="add" title="Adding a document">
        <p>
          Text rather than a file upload, because that is what an API caller actually has: a row
          from a CMS, a help-centre article, a product description. The dashboard covers files.
        </p>
        <CodeTabs samples={TRAINING} />
      </DocSection>

      <DocSection id="status" title="Knowing when it is ready">
        <p>
          Poll <code>GET /documents</code> and wait for <code>status</code> to reach{' '}
          <code>INDEXED</code>. Anything else means the agent cannot answer from it yet, and{' '}
          <code>FAILED</code> means it never will — <code>statusMessage</code> says why.
        </p>

        <DocTable
          head={['Status', 'Means']}
          rows={[
            ['UPLOADED', 'Accepted, waiting to be processed.'],
            ['SCANNING', 'Being checked for malware.'],
            ['PARSING', 'Text is being extracted.'],
            ['CHUNKING', 'Being split into passages.'],
            ['EMBEDDING', 'Passages are being indexed.'],
            ['INDEXED', 'Ready. The agent can answer from it.'],
            ['FAILED', 'Something went wrong. See statusMessage.'],
            ['ARCHIVED', 'Removed. Not used for answers.'],
          ]}
        />

        <p>
          More statuses may be added. Do not switch exhaustively on this — check for{' '}
          <code>INDEXED</code> and <code>FAILED</code> and treat everything else as &ldquo;still
          working&rdquo;.
        </p>
      </DocSection>

      <DocSection id="websites" title="Adding a website">
        <p>
          <code>POST /documents/website</code> crawls a site. It respects{' '}
          <code>robots.txt</code> — a site that disallows crawlers is refused, with a message
          saying so, rather than crawled anyway.
        </p>
        <p>
          A crawl of forty pages takes minutes, so this also returns 202 and the same polling
          applies. <code>depth</code> controls how far it follows links; <code>1</code> means the
          page you named and the pages it links to.
        </p>
      </DocSection>

      <DocSection id="removing" title="Removing a document">
        <p>
          <code>DELETE /documents/&#123;id&#125;</code> stops the agent answering from it and frees
          the storage against your plan. The stored file is deleted too — keeping it would be the
          wrong answer to both &ldquo;did you delete my data&rdquo; and &ldquo;why is the storage
          bill this high&rdquo;.
        </p>
        <p>
          There is no undo. A key with the <code>train</code> scope can empty your knowledge base,
          which is why it is worth issuing separate keys rather than one key for everything.
        </p>
      </DocSection>

      <DocSection id="limits" title="What counts against your plan">
        <p>
          Documents count towards your plan&rsquo;s data-source and storage quotas. A request that
          would exceed either is refused with a <code>422</code> naming the quota, before anything
          is stored — you are never charged for an upload that was rejected.
        </p>
      </DocSection>
    </DocPage>
  );
}
