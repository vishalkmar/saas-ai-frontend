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
        <code>POST /documents</code> answers <strong>202</strong>, not 201. The document has been accepted; it
        is not yet searchable. Parsing, chunking and embedding happen afterwards, and a question asked in
        between will honestly say it does not know.
      </Callout>

      <DocSection id="add" title="Adding a document">
        <p>
          Text rather than a file upload, because that is what an API caller actually has: a row from a CMS, a
          help-centre article, a product description. The dashboard covers files.
        </p>
        <p>
          SDK snippets reuse the client configured in the SDK guide. Other language snippets show the
          ingestion portion of your HTTP application. Use a finite polling deadline, stop on FAILED or
          ARCHIVED, and inspect the existing source instead of uploading again after a timeout.
        </p>
        <CodeTabs samples={TRAINING} />
      </DocSection>

      <DocSection id="status" title="Knowing when it is ready">
        <p>
          Poll <code>GET /documents</code> and wait for <code>status</code> to reach <code>INDEXED</code>.
          Anything else means the agent cannot answer from it yet, and <code>FAILED</code> means it never will
          — <code>statusMessage</code> says why.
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
          More statuses may be added. Do not switch exhaustively on this — check for <code>INDEXED</code>,{' '}
          <code>FAILED</code> and <code>ARCHIVED</code>. Stop polling on failure or archive. Treat unfamiliar
          states as unknown, with a finite polling deadline.
        </p>
      </DocSection>

      <DocSection id="websites" title="Adding a website">
        <p>
          <code>POST /documents/website</code> crawls a site. It respects <code>robots.txt</code> — a site
          that disallows crawlers is refused, with a message saying so, rather than crawled anyway.
        </p>
        <p>
          A crawl of forty pages takes minutes, so this also returns 202 and the same polling applies.{' '}
          <code>depth</code> controls how far it follows links; <code>1</code> means the page you named and
          the pages it links to.
        </p>
      </DocSection>

      <DocSection id="records" title="Keep it in sync with your platform">
        <p>
          For data that changes — products, prices, stock, articles, listings — send <strong>records</strong> instead
          of documents. <code>PUT /knowledge/records</code> takes up to 200 records, each with <em>your</em> id, a
          title, text, a link and any other fields. Send the same id again to update it: unchanged records are
          skipped, changed ones are re-learned within seconds. <code>DELETE /knowledge/records</code> with{' '}
          <code>ids</code> makes the agent forget them at once.
        </p>
        <pre className="overflow-x-auto rounded-lg bg-surface-sunken p-3 text-xs text-ink">{`PUT /v1/knowledge/records
Authorization: Bearer <the agent's sync key>

{ "records": [
  { "id": "sku-123", "title": "Blue mug", "content": "A 350 ml ceramic mug.",
    "url": "https://yourshop.com/p/sku-123", "fields": { "price": 499, "stock": 12 } }
] }`}</pre>
        <p>
          Use the agent&apos;s <strong>sync key</strong> (Training Studio → Data Sync): it can only train that one
          agent. Call it after a save, from a queue or on a cron. You can also let us fetch one JSON URL of yours, or
          run a read-only query on your database (directly or through an SSH tunnel), on a schedule — set those up on
          the same tab.
        </p>
      </DocSection>

      <DocSection id="removing" title="Removing a document">
        <p>
          <code>DELETE /documents/&#123;id&#125;</code> stops the agent answering from it and frees the
          storage against your plan. The stored file is deleted too — keeping it would be the wrong answer to
          both &ldquo;did you delete my data&rdquo; and &ldquo;why is the storage bill this high&rdquo;.
        </p>
        <p>
          There is no undo. A key with the <code>train</code> scope can empty your knowledge base, which is
          why it is worth issuing separate keys rather than one key for everything.
        </p>
      </DocSection>

      <DocSection id="limits" title="What counts against your plan">
        <p>
          The effective public JSON body ceiling is 1 MiB, including encoding overhead. Use dashboard file
          uploads for larger files. A <code>sk_test_</code> key does not simulate ingestion or deletion: these
          change real sources.
        </p>
        <p>
          List polling is bounded: <code>limit</code> defaults to 50 and accepts up to 100. There is no public
          document-by-ID GET or cursor. Keep the ID returned by creation and inspect Data Sources if it is
          absent from the newest matching records. Do not upload again simply because a polling deadline
          expired.
        </p>
        <p>
          Documents count towards your plan&rsquo;s data-source and storage quotas. A request that would
          exceed either is refused with a <code>422</code> naming the quota, before anything is stored — you
          are never charged for an upload that was rejected.
        </p>
      </DocSection>
    </DocPage>
  );
}
