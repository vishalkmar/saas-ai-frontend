import { useState } from 'react';
import {
  AlertCircle,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  Lock,
  Presentation,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';

import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '@/components/ui/Card.jsx';
import { FormError } from '@/components/ui/Field.jsx';
import { EmptyState, ErrorState, LoadingState, Spinner } from '@/components/ui/states.jsx';
import { STATUS_TONES } from '@/components/ui/status-tones.js';
import {
  downloadReport,
  isPending,
  useDeleteReport,
  useGenerateReport,
  useReports,
  useRerunReport,
} from '@/lib/api/reports.js';
import { formatBytes, formatDateTime, formatDuration } from '@/lib/format.js';
import { useCan } from '@/lib/permissions.js';

/**
 * Reports Generator (modules 28.05, 28.06).
 *
 * Ask a question in plain language, pick a format, get a file. The screen's
 * job beyond that is to be honest about three things:
 *
 * - **What the plan allows.** Each format is its own entitlement, so a format
 *   the plan lacks is shown locked rather than hidden — and the allowance for
 *   the month is on screen before somebody spends it.
 * - **What the report was made from.** Workspace activity is this product's
 *   own record of conversations and usage; a connected database is the
 *   customer's. They are different sources with different trust, and the
 *   choice is explicit rather than inferred from the question.
 * - **Why a report failed.** The server writes the reason for the person who
 *   asked ("this question cannot be answered from your workspace data: …"),
 *   and it is shown in full, not as "Failed".
 */

const FORMATS = [
  { value: 'PDF', label: 'PDF', icon: FileText, hint: 'To read or send' },
  { value: 'XLSX', label: 'Excel', icon: FileSpreadsheet, hint: 'To sort, filter and pivot' },
  { value: 'PPTX', label: 'PowerPoint', icon: Presentation, hint: 'To present' },
];

const EXAMPLES = {
  workspace: [
    'Conversations per channel last month',
    'Messages per day over the last 30 days',
    'Which agent had the most thumbs-down feedback this quarter?',
    'Average conversation rating by week since 1 October',
  ],
  database: ['Orders by status this month', 'Top 10 customers by total order value'],
};

const STATUS_LABELS = { QUEUED: 'Queued', RUNNING: 'Generating', COMPLETED: 'Ready', FAILED: 'Failed' };

export function ReportsPage() {
  const can = useCan();
  const reports = useReports();

  if (!can('reports:read')) {
    return (
      <div className="space-y-6">
        <PageHeader />
        <EmptyState
          icon={Lock}
          title="Your role does not include reports"
          description="A report reads your whole workspace’s conversations. Ask an Owner if you need one."
        />
      </div>
    );
  }

  if (reports.isLoading) return <LoadingState label="Loading reports…" />;
  if (reports.isError) return <ErrorState error={reports.error} onRetry={reports.refetch} />;

  const list = reports.data?.data ?? [];
  const quota = reports.data?.quota ?? {};
  const anyFormat = Object.values(quota.formats ?? {}).some(Boolean);

  return (
    <div className="space-y-6">
      <PageHeader quota={quota} />

      {can('reports:generate') &&
        (anyFormat ? (
          <GenerateForm quota={quota} />
        ) : (
          <Card>
            <CardBody className="flex flex-col items-center gap-3 py-10 text-center">
              <Lock className="size-6 text-ink-subtle" aria-hidden />
              <p className="max-w-sm text-sm text-ink-muted">
                Your plan does not include reports. Generate PDF, Excel and PowerPoint files from a
                plain-language question on a plan that does.
              </p>
              <Button to="/app/usage" size="sm" variant="secondary">
                See plans
              </Button>
            </CardBody>
          </Card>
        ))}

      <History reports={list} retentionDays={quota.retentionDays} />
    </div>
  );
}

function PageHeader({ quota }) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold text-ink">Reports Generator</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Ask a question about your workspace and get it back as a formatted file.
        </p>
      </div>
      {quota ? <Allowance quota={quota} /> : null}
    </header>
  );
}

function Allowance({ quota }) {
  if (quota.used === undefined) return null;

  const text =
    quota.limit === null
      ? `${quota.used} this month · unlimited`
      : `${quota.used} of ${quota.limit} this month`;
  const exhausted = quota.limit !== null && quota.used >= quota.limit;

  return (
    <p
      className={`rounded-full px-3 py-1 text-xs font-medium ${
        exhausted ? 'bg-danger-soft text-danger' : 'bg-surface-sunken text-ink-muted'
      }`}
      aria-label="Report allowance"
    >
      {text}
    </p>
  );
}

// =============================================================================

function GenerateForm({ quota }) {
  const generate = useGenerateReport();
  const formats = quota.formats ?? {};
  const firstAvailable = FORMATS.find((f) => formats[f.value])?.value ?? 'PDF';

  const [question, setQuestion] = useState('');
  const [format, setFormat] = useState(firstAvailable);
  const [source, setSource] = useState('workspace');

  const busy = quota.inFlight >= quota.maxInFlight;
  const exhausted = quota.limit !== null && quota.used + quota.inFlight >= quota.limit;
  const tooShort = question.trim().length < 5;

  const submit = (event) => {
    event.preventDefault();
    generate.mutate({ question: question.trim(), format, source }, { onSuccess: () => setQuestion('') });
  };

  let blocker = null;
  if (exhausted) blocker = 'You have used this month’s report allowance.';
  else if (busy) {
    blocker = `${quota.maxInFlight} reports are generating. You can start another when one finishes.`;
  }

  return (
    <Card role="region" aria-label="New report">
      <CardHeader title="New report" description="Describe what to count and how to group it." />
      <CardBody>
        <form className="space-y-5" onSubmit={submit}>
          {generate.isError ? <FormError>{generate.error.message}</FormError> : null}

          <div>
            <label htmlFor="report-question" className="block text-sm font-medium text-ink">
              Question
            </label>
            <textarea
              id="report-question"
              rows={3}
              maxLength={500}
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder={EXAMPLES[source][0]}
              className="mt-1.5 block w-full rounded-lg border border-line-strong bg-surface-raised px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-brand-500/40"
            />
            <div className="mt-2 flex flex-wrap gap-2" aria-label="Example questions">
              {EXAMPLES[source].map((example) => (
                <button
                  key={example}
                  type="button"
                  onClick={() => setQuestion(example)}
                  className="rounded-full border border-line px-2.5 py-1 text-xs text-ink-muted hover:border-brand-500 hover:text-ink"
                >
                  {example}
                </button>
              ))}
            </div>
          </div>

          <fieldset>
            <legend className="mb-2 text-sm font-medium text-ink">Data</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              <Choice
                name="source"
                checked={source === 'workspace'}
                onChange={() => setSource('workspace')}
                icon={Sparkles}
                label="Workspace activity"
                hint="Conversations, messages, usage and knowledge sources on this platform."
              />
              <Choice
                name="source"
                checked={source === 'database'}
                onChange={() => setSource('database')}
                icon={Database}
                label="Connected database"
                hint={
                  quota.databaseAvailable
                    ? 'The tables you shared on the Database card, read-only.'
                    : 'Needs the database connector on your plan.'
                }
                disabled={!quota.databaseAvailable}
              />
            </div>
          </fieldset>

          <fieldset>
            <legend className="mb-2 text-sm font-medium text-ink">Format</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {FORMATS.map((option) => (
                <Choice
                  key={option.value}
                  name="format"
                  checked={format === option.value}
                  onChange={() => setFormat(option.value)}
                  icon={option.icon}
                  label={option.label}
                  hint={formats[option.value] ? option.hint : 'Not on your plan'}
                  disabled={!formats[option.value]}
                />
              ))}
            </div>
          </fieldset>

          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="submit"
              disabled={generate.isPending || tooShort || Boolean(blocker) || !formats[format]}
            >
              {generate.isPending ? 'Starting…' : 'Generate report'}
            </Button>
            {blocker ? <p className="text-sm text-ink-muted">{blocker}</p> : null}
          </div>
        </form>
      </CardBody>
    </Card>
  );
}

function Choice({ name, checked, onChange, icon: Icon, label, hint, disabled = false }) {
  return (
    <label
      className={`flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5 text-sm ${
        checked ? 'border-brand-500 bg-brand-500/5' : 'border-line'
      } ${disabled ? 'cursor-not-allowed opacity-60' : ''}`}
    >
      <input
        type="radio"
        name={name}
        className="sr-only"
        checked={checked}
        onChange={onChange}
        disabled={disabled}
        aria-label={label}
      />
      <Icon className="mt-0.5 size-4 shrink-0 text-ink-muted" aria-hidden />
      <span>
        <span className="flex items-center gap-1.5 font-medium text-ink">
          {label}
          {disabled ? <Lock className="size-3 text-ink-subtle" aria-hidden /> : null}
        </span>
        <span className="block text-xs text-ink-muted">{hint}</span>
      </span>
    </label>
  );
}

// =============================================================================

function History({ reports, retentionDays }) {
  return (
    <Card role="region" aria-label="Report history">
      <CardHeader
        title="History"
        description={
          retentionDays ? `Files are kept for ${retentionDays} days. Any report can be run again.` : undefined
        }
      />
      <CardBody className="p-0">
        {reports.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No reports yet"
            description="Reports you generate appear here, ready to download again."
          />
        ) : (
          <ul className="divide-y divide-line">
            {reports.map((report) => (
              <ReportRow key={report.id} report={report} />
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  );
}

function ReportRow({ report }) {
  const can = useCan();
  const rerun = useRerunReport();
  const remove = useDeleteReport();
  const [confirming, setConfirming] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [failure, setFailure] = useState(null);

  const format = FORMATS.find((f) => f.value === report.format);
  const pending = isPending(report);

  const handleDownload = async () => {
    setDownloading(true);
    setFailure(null);
    try {
      await downloadReport(report);
    } catch (error) {
      setFailure(error.message ?? 'Could not download that report.');
    } finally {
      setDownloading(false);
    }
  };

  const details = [
    formatDateTime(report.createdAt),
    report.requestedBy,
    report.source === 'database' ? 'Connected database' : 'Workspace activity',
    report.rowCount !== null && report.rowCount !== undefined ? `${report.rowCount} rows` : null,
    report.sizeBytes ? formatBytes(report.sizeBytes) : null,
    report.generationMs ? `made in ${formatDuration(report.generationMs)}` : null,
  ].filter(Boolean);

  return (
    <li className="space-y-2 px-4 py-4" aria-label={report.title}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink">
            {format ? <format.icon className="size-4 text-ink-muted" aria-hidden /> : null}
            <span className="truncate">{report.title}</span>
            <Badge tone="neutral">{format?.label ?? report.format}</Badge>
            <Badge tone={STATUS_TONES[report.status] ?? 'neutral'}>
              {pending ? <Spinner className="size-3" /> : null}
              {report.expired ? 'Expired' : STATUS_LABELS[report.status]}
            </Badge>
          </p>
          <p className="mt-1 text-sm text-ink-muted">“{report.question}”</p>
          <p className="mt-1 text-xs text-ink-subtle">{details.join(' · ')}</p>
        </div>

        <div className="flex shrink-0 flex-wrap gap-2">
          {report.available ? (
            <Button
              size="sm"
              onClick={handleDownload}
              disabled={downloading}
              aria-label={`Download ${report.title}`}
            >
              <Download className="size-3.5" aria-hidden />
              {downloading ? 'Preparing…' : 'Download'}
            </Button>
          ) : null}
          {!pending && can('reports:generate') ? (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => rerun.mutate(report.id, { onError: (error) => setFailure(error.message) })}
              disabled={rerun.isPending}
              aria-label={`Run ${report.title} again`}
            >
              <RotateCcw className="size-3.5" aria-hidden />
              Run again
            </Button>
          ) : null}
          {!pending && !confirming && can('reports:delete') ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setConfirming(true)}
              aria-label={`Delete ${report.title}`}
            >
              <Trash2 className="size-3.5" aria-hidden />
            </Button>
          ) : null}
          {confirming ? (
            <>
              <Button
                size="sm"
                variant="danger"
                onClick={() => remove.mutate(report.id, { onError: (error) => setFailure(error.message) })}
                disabled={remove.isPending}
              >
                Delete
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>
                Keep
              </Button>
            </>
          ) : null}
        </div>
      </div>

      {report.status === 'COMPLETED' && report.summary ? (
        <p className="rounded-lg bg-surface-sunken px-3 py-2 text-sm text-ink">{report.summary}</p>
      ) : null}

      {report.status === 'FAILED' || (report.status === 'QUEUED' && report.errorMessage) ? (
        <p
          role={report.status === 'FAILED' ? 'alert' : undefined}
          className="flex items-start gap-2 text-sm text-danger"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            {report.errorMessage ?? 'The report could not be generated.'}
            {report.status === 'QUEUED' ? ' Retrying shortly.' : ''}
          </span>
        </p>
      ) : null}

      {failure ? <FormError>{failure}</FormError> : null}
    </li>
  );
}
