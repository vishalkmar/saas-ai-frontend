import { CheckCircle2, CircleSlash } from 'lucide-react';

import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader, StatTile } from '@/components/ui/Card.jsx';
import { DataTable } from '@/components/ui/DataTable.jsx';
import { useConfirm, useToast } from '@/components/ui/feedback.jsx';
import { PageHeader } from '@/components/ui/PageHeader.jsx';
import { ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import { isForbidden, useJobs, useRunJob, useSystemOverview } from '@/lib/api/console.js';
import { formatDateTime } from '@/lib/format.js';
import { SuperAdminOnly } from './StaffPage.jsx';
import { useCan } from '@/lib/permissions.js';

/**
 * System Settings (Phase 36). Super Admin only.
 *
 * What is running and what is configured, at a glance: the build, the
 * database, the scheduler, and each provider as configured or not — never a
 * secret's value. Then the scheduled jobs, with a preview (dry run) where the
 * job supports one, and a run-now that says plainly it is real.
 *
 * Configuration itself stays in the environment, not in this screen: a
 * setting changed from a web page is a setting nobody reviewed.
 */

const uptime = (seconds) => {
  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor((seconds % 86_400) / 3600);
  return days ? `${days}d ${hours}h` : `${hours}h ${Math.floor((seconds % 3600) / 60)}m`;
};

function Jobs() {
  const jobs = useJobs();
  const run = useRunJob();
  const mayRun = useCan()('system:run_jobs');
  const confirm = useConfirm();
  const toast = useToast();

  const report = (name, data, preview) => {
    if (data.skipped) {
      toast.info(`${name} did not run`, {
        description:
          data.reason === 'dry_run_not_supported'
            ? 'This job has no preview. Use “Run now” to run it for real.'
            : 'Another instance is running it right now.',
      });
    } else if (data.status === 'failed') {
      toast.error(`${name} failed`, { description: data.error });
    } else {
      toast.success(preview ? `Preview of ${name} finished — nothing was changed` : `${name} finished`, {
        description: `Took ${data.durationMs} ms.`,
      });
    }
  };

  const trigger = async (job, preview) => {
    if (!preview) {
      const ok = await confirm({
        title: `Run ${job.name} now?`,
        description: `This runs for real, exactly as the schedule would: ${job.description} ${
          job.supportsDryRun ? 'Use Preview first to see what it would do.' : ''
        }`,
        confirmLabel: 'Run for real',
        destructive: true,
      });
      if (!ok) return;
    }
    try {
      const result = await run.mutateAsync({ name: job.name, dryRun: preview });
      report(job.name, result.data, preview);
    } catch (error) {
      toast.error(error.message ?? 'The job could not be started.');
    }
  };

  return (
    <Card>
      <CardHeader
        title="Scheduled jobs"
        description="What runs on its own, and how it went last time on this instance."
      />
      <DataTable
        caption="Scheduled jobs"
        loading={jobs.isLoading}
        error={jobs.error}
        onRetry={jobs.refetch}
        rows={jobs.data?.jobs}
        rowKey={(job) => job.name}
        initialSort={{ key: 'name', direction: 'asc' }}
        empty={{ title: 'No jobs registered' }}
        columns={[
          {
            key: 'name',
            header: 'Job',
            sortValue: (job) => job.name,
            render: (job) => (
              <div>
                <code className="text-xs text-ink">{job.name}</code>
                <p className="max-w-md text-xs text-ink-muted">{job.description}</p>
              </div>
            ),
          },
          {
            key: 'schedule',
            header: 'Schedule',
            render: (job) => <code className="text-xs">{job.schedule}</code>,
          },
          {
            key: 'lastRun',
            header: 'Last run',
            sortValue: (job) => job.lastRun?.ranAt ?? null,
            render: (job) =>
              job.lastRun ? (
                <span className="flex items-center gap-2">
                  <Badge tone={job.lastRun.status === 'ok' ? 'success' : 'danger'}>
                    {job.lastRun.status}
                  </Badge>
                  <span className="text-xs text-ink-muted">{formatDateTime(job.lastRun.ranAt)}</span>
                </span>
              ) : (
                <span className="text-ink-muted">Not on this instance</span>
              ),
          },
          {
            key: 'actions',
            header: <span className="sr-only">Actions</span>,
            align: 'right',
            render: (job) =>
              mayRun ? (
                <span className="inline-flex gap-1">
                  {job.supportsDryRun ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => trigger(job, true)}
                      disabled={run.isPending}
                    >
                      Preview
                    </Button>
                  ) : null}
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => trigger(job, false)}
                    disabled={run.isPending}
                  >
                    Run now
                  </Button>
                </span>
              ) : null,
          },
        ]}
      />
    </Card>
  );
}

export function SystemSettingsPage() {
  const system = useSystemOverview();

  const header = (
    <PageHeader
      className="mb-2"
      title="System Settings"
      description="What is running and what is configured. Settings themselves live in the deployment's environment, where they are reviewed."
    />
  );

  if (isForbidden(system.error)) {
    return (
      <div className="mx-auto max-w-6xl p-6">
        {header}
        <SuperAdminOnly what="see the system settings" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      {header}

      {system.isLoading ? <SkeletonRows rows={4} /> : null}
      {system.error ? <ErrorState error={system.error} onRetry={system.refetch} /> : null}

      {system.data ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatTile
              label="Release"
              value={system.data.release?.slice(0, 8) ?? 'unset'}
              hint={system.data.environment}
            />
            <StatTile
              label="Database"
              value={system.data.database.status === 'ok' ? 'Up' : 'Down'}
              hint={
                system.data.database.latencyMs != null
                  ? `${system.data.database.latencyMs} ms`
                  : system.data.database.error
              }
              tone={system.data.database.status === 'ok' ? 'default' : 'negative'}
            />
            <StatTile
              label="Scheduler"
              value={system.data.scheduler.enabled ? 'On' : 'Off'}
              hint={
                system.data.scheduler.failingJobs.length
                  ? `${system.data.scheduler.failingJobs.length} failing`
                  : `${system.data.scheduler.jobs} jobs · ${system.data.scheduler.timezone}`
              }
              tone={system.data.scheduler.failingJobs.length ? 'negative' : 'default'}
            />
            <StatTile
              label="Up for"
              value={uptime(system.data.uptimeSeconds)}
              hint={`Node ${system.data.nodeVersion}`}
            />
          </div>

          <Card>
            <CardHeader
              title="Services"
              description="Configured or not. Values are never shown here; they are set in the environment."
            />
            <CardBody className="p-0">
              <ul className="divide-y divide-line">
                {system.data.providers.map((provider) => (
                  <li key={provider.key} className="flex items-center gap-3 px-5 py-3">
                    {provider.configured ? (
                      <CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden="true" />
                    ) : (
                      <CircleSlash className="size-4 shrink-0 text-warning" aria-hidden="true" />
                    )}
                    <span className="flex-1 text-sm text-ink">{provider.label}</span>
                    {provider.note ? (
                      <span className="hidden text-xs text-ink-muted sm:inline">{provider.note}</span>
                    ) : null}
                    <Badge tone={provider.configured ? 'success' : 'warning'}>
                      {provider.configured ? 'Configured' : 'Not configured'}
                    </Badge>
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>

          <Jobs />
        </>
      ) : null}
    </div>
  );
}
