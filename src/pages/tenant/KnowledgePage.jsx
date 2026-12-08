import { Fragment, useState } from 'react';
import { Database, Eye, Globe, RefreshCw, Trash2 } from 'lucide-react';

import { CrawlDetails } from '@/components/CrawlDetails.jsx';
import { TranscriptReview } from '@/components/TranscriptReview.jsx';
import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { PageHeader } from '@/components/ui/PageHeader.jsx';
import { Card, CardBody, CardHeader } from '@/components/ui/Card.jsx';
import { useConfirm, useToast } from '@/components/ui/feedback.jsx';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import { useDataSources, useDeleteSource, useIngestionJobs, useRetryJob } from '@/lib/api/training.js';
import { formatBytes, formatDateTime, formatDuration, formatEnum } from '@/lib/format.js';
import { useCan } from '@/lib/permissions.js';

/**
 * Data Sources and the ingestion queue (module 13.09).
 *
 * ## Two tables, because they answer two different questions
 *
 * "What does my agent know?" is the source list. "Why is that document still
 * not ready?" is the queue. Merging them produces a table where a finished file
 * and a retrying job compete for the same row, and neither question gets a
 * clear answer.
 *
 * The queue polls only while something is moving — see `useIngestionJobs`.
 */

/** Every status the pipeline can be in, and what it means to a person. */
const STAGE_LABEL = {
  UPLOADED: 'Queued',
  SCANNING: 'Checking for malware',
  PARSING: 'Reading the text',
  CHUNKING: 'Splitting into passages',
  EMBEDDING: 'Indexing',
  INDEXED: 'Ready',
  FAILED: 'Failed',
  ARCHIVED: 'Removed',
};

const SOURCE_TONE = {
  INDEXED: 'success',
  FAILED: 'danger',
  ARCHIVED: 'neutral',
};

/** Types whose reading is a machine's guess, and so is worth correcting. */
const MEDIA_TYPES = new Set(['AUDIO', 'VIDEO', 'IMAGE']);

const JOB_TONE = {
  SUCCEEDED: 'success',
  RUNNING: 'info',
  QUEUED: 'neutral',
  FAILED: 'warning',
  DEAD: 'danger',
  CANCELLED: 'neutral',
};

export function KnowledgePage() {
  const can = useCan();
  const sources = useDataSources();
  const jobs = useIngestionJobs();
  const [failure, setFailure] = useState(null);
  const [reviewing, setReviewing] = useState(null);
  const [expanded, setExpanded] = useState(null);

  const retry = useRetryJob();
  const remove = useDeleteSource();

  const list = sources.data?.data ?? [];
  const storage = sources.data?.storage;
  const summary = jobs.data?.summary;

  const confirm = useConfirm();
  const toast = useToast();

  async function run(action, done) {
    setFailure(null);
    try {
      await action();
      if (done) toast.success(done);
    } catch (error) {
      setFailure(error.message ?? 'That did not work.');
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
      <PageHeader
        className="mb-0"
        title="Data Sources"
        description="Everything your agent answers from, and how each source is doing. Add more in the Training Studio."
        meta={
          <Badge tone="neutral">
            {list.length} {list.length === 1 ? 'source' : 'sources'}
            {storage && !storage.unlimited
              ? ` · ${formatBytes(storage.usedBytes)} of ${storage.limitMb} MB`
              : ''}
          </Badge>
        }
        actions={
          can('knowledge:add') ? (
            <Button to="/app/training" size="sm">
              Add documents
            </Button>
          ) : null
        }
      />

      {failure ? (
        <p role="alert" className="rounded-lg border border-danger/30 bg-danger-soft p-3 text-sm text-danger">
          {failure}
        </p>
      ) : null}

      {summary?.active > 0 ? (
        <p className="rounded-lg border border-brand-100 bg-brand-50 p-3 text-sm text-brand-900">
          {summary.active} {summary.active === 1 ? 'document is' : 'documents are'} still being processed.
          This page updates on its own.
        </p>
      ) : null}

      <Card>
        <CardHeader title="Documents" description="What your agent can answer from." />
        <CardBody className="p-0">
          {sources.isPending ? (
            <SkeletonRows rows={4} className="p-4" />
          ) : sources.error ? (
            <ErrorState error={sources.error} onRetry={sources.refetch} />
          ) : list.length === 0 ? (
            <EmptyState
              icon={Database}
              title="Nothing here yet"
              description="Upload a document in the Training Studio and it will appear here as it is processed."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">Documents in your knowledge base</caption>
                <thead className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-muted">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Document
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Status
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Size
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      Added
                    </th>
                    <th scope="col" className="px-4 py-3 text-right font-medium">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {list.map((source) => (
                    <Fragment key={source.id}>
                      <tr className="hover:bg-surface-sunken">
                        <td className="px-4 py-3">
                          <p className="truncate font-medium text-ink">{source.name}</p>
                          <p className="text-xs text-ink-subtle">{formatEnum(source.type)}</p>
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone={SOURCE_TONE[source.status] ?? 'info'}>
                            {STAGE_LABEL[source.status] ?? formatEnum(source.status)}
                          </Badge>
                          {/*
                          The message, not just the badge. "Failed" tells
                          somebody nothing they can act on; "this file did not
                          pass the malware scan" tells them to stop looking for
                          a bug in our product.
                        */}
                          {source.statusMessage ? (
                            <p className="mt-1 max-w-xs text-xs text-ink-muted">{source.statusMessage}</p>
                          ) : null}
                        </td>
                        <td className="px-4 py-3 tabular-nums text-ink-muted">
                          {source.sizeBytes == null ? '—' : formatBytes(source.sizeBytes)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-ink-muted">
                          {formatDateTime(source.createdAt)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex justify-end gap-1">
                            {/*
                            Only once there is something to look at. Offering it
                            on a file still being processed opens an empty
                            panel, which reads as a bug.
                          */}
                            {source.type === 'WEBPAGE' ? (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setExpanded(expanded === source.id ? null : source.id)}
                              >
                                <Globe className="size-3.5" aria-hidden />
                                {expanded === source.id ? 'Hide pages' : 'Pages'}
                              </Button>
                            ) : null}

                            {source.chunkCount > 0 || source.status === 'EMBEDDING' ? (
                              <Button size="sm" variant="ghost" onClick={() => setReviewing(source)}>
                                <Eye className="size-3.5" aria-hidden />
                                {MEDIA_TYPES.has(source.type) ? 'Review' : 'View'}
                              </Button>
                            ) : null}

                            {can('knowledge:delete') ? (
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={remove.isPending}
                                onClick={async () => {
                                  const ok = await confirm({
                                    title: `Remove ${source.name}?`,
                                    description:
                                      'Your agent stops answering from it straight away, and the storage is freed. This cannot be undone.',
                                    confirmLabel: 'Remove',
                                    destructive: true,
                                  });
                                  if (ok) run(() => remove.mutateAsync(source.id), `Removed ${source.name}`);
                                }}
                                className="text-danger hover:bg-danger-soft"
                              >
                                <Trash2 className="size-3.5" aria-hidden />
                                Remove
                              </Button>
                            ) : null}
                          </div>
                        </td>
                      </tr>

                      {source.type === 'WEBPAGE' && expanded === source.id ? (
                        <tr>
                          <td colSpan={5} className="p-0">
                            <CrawlDetails source={source} onFailure={setFailure} />
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Processing queue"
          description={
            summary
              ? `${summary.succeeded} done · ${summary.active} in progress · ${summary.dead} need attention`
              : 'What the pipeline is working on.'
          }
        />
        <CardBody className="p-0">
          {jobs.isPending ? (
            <SkeletonRows rows={3} className="p-4" />
          ) : jobs.error ? (
            <ErrorState error={jobs.error} onRetry={jobs.refetch} />
          ) : (jobs.data?.data ?? []).length === 0 ? (
            <EmptyState
              icon={RefreshCw}
              title="Nothing in the queue"
              description="Jobs appear here while your documents are being processed."
            />
          ) : (
            <ul className="divide-y divide-line">
              {jobs.data.data.map((job) => (
                <li key={job.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-ink">
                      {job.dataSource?.name ?? 'Removed document'}
                    </p>
                    <p className="text-xs text-ink-subtle">
                      {job.progressNote || STAGE_LABEL[job.stage] || formatEnum(job.stage)}
                      {job.attempt > 0 ? ` · attempt ${job.attempt} of ${job.maxAttempts}` : ''}
                      {job.durationMs != null ? ` · ${formatDuration(job.durationMs)}` : ''}
                    </p>

                    {/*
                      A bar only while it is running (module 15.07).
                      Transcribing a forty-minute recording is one stage that
                      takes twenty minutes, and a spinner cannot be told apart
                      from a stuck job — by the customer or by us.
                    */}
                    {job.status === 'RUNNING' ? (
                      <div
                        className="mt-1.5 h-1 overflow-hidden rounded-full bg-surface-sunken"
                        role="progressbar"
                        aria-valuenow={job.progress ?? 0}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label={`Processing ${job.dataSource?.name ?? 'a file'}`}
                      >
                        <div
                          className="h-full rounded-full bg-brand-500 transition-[width] duration-500"
                          style={{ width: `${job.progress ?? 0}%` }}
                        />
                      </div>
                    ) : null}

                    {job.error ? <p className="mt-1 text-xs text-danger">{job.error}</p> : null}
                  </div>

                  <Badge tone={JOB_TONE[job.status] ?? 'neutral'}>
                    {/*
                      "Will retry" and "nobody is coming" look identical if both
                      say Failed, and the difference decides whether the
                      customer needs to do anything at all.
                    */}
                    {job.willRetry ? 'Retrying' : formatEnum(job.status)}
                  </Badge>

                  {job.status === 'DEAD' && can('knowledge:add') ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={retry.isPending}
                      onClick={() => run(() => retry.mutateAsync(job.id))}
                    >
                      <RefreshCw className="size-3.5" aria-hidden />
                      Try again
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>

      {reviewing ? <TranscriptReview dataSource={reviewing} onClose={() => setReviewing(null)} /> : null}
    </div>
  );
}
