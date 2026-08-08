import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, XCircle } from 'lucide-react';

import { Badge } from '@/components/ui/Badge.jsx';
import { Card, CardBody, CardHeader, StatTile } from '@/components/ui/Card.jsx';
import { ErrorState, LoadingState } from '@/components/ui/states.jsx';
import { api } from '@/lib/api-client.js';

/**
 * The first screen wired to a real endpoint, end to end: browser → Vite proxy →
 * Express → Prisma → Postgres, with no mock data anywhere in the path.
 *
 * It exists to prove the seam works from Phase 0 — if this page is green, the
 * API client, error envelope, query layer and readiness probe are all correct,
 * and every later screen inherits a known-good foundation.
 */
export function StatusPage() {
  const health = useQuery({
    queryKey: ['health'],
    queryFn: ({ signal }) => api.get('/health', { signal }),
    refetchInterval: 30_000,
  });

  const readiness = useQuery({
    queryKey: ['health', 'ready'],
    queryFn: ({ signal }) => api.get('/health/ready', { signal }),
    refetchInterval: 30_000,
    // A 503 from the readiness probe is a real answer ("degraded"), not a
    // transport failure — the screen renders it rather than retrying blindly.
    retry: false,
  });

  return (
    <div className="mx-auto max-w-4xl px-6 py-16">
      <h1 className="text-2xl font-semibold text-ink">System status</h1>
      <p className="mt-2 text-sm text-ink-muted">
        Live health of the platform API and its dependencies. Refreshes every 30 seconds.
      </p>

      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        <StatTile
          label="API"
          value={stateLabel(health, { ok: 'Operational', failed: 'Unreachable' })}
          tone={stateTone(health)}
          hint={health.data?.env ? `environment: ${health.data.env}` : undefined}
        />
        <StatTile
          label="Uptime"
          value={health.data ? formatUptime(health.data.uptimeSeconds) : '—'}
          hint="since last deploy"
        />
        <StatTile
          label="Dependencies"
          value={stateLabel(readiness, { ok: dependencyLabel(readiness), failed: 'Unreachable' })}
          tone={readiness.data?.status === 'ready' ? 'positive' : stateTone(readiness)}
        />
      </div>

      <Card className="mt-6">
        <CardHeader
          title="Dependency checks"
          description="Each service the API cannot serve traffic without."
        />

        {readiness.isPending ? <LoadingState label="Checking dependencies…" /> : null}

        {readiness.isError && !readiness.error?.details ? (
          <ErrorState error={readiness.error} onRetry={() => readiness.refetch()} />
        ) : null}

        {readiness.data ? (
          <CardBody className="divide-y divide-line p-0">
            {Object.entries(readiness.data.checks ?? {}).map(([name, check]) => (
              <div key={name} className="flex items-center justify-between gap-4 px-5 py-3.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  {check.status === 'ok' ? (
                    <CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden="true" />
                  ) : (
                    <XCircle className="size-4 shrink-0 text-danger" aria-hidden="true" />
                  )}
                  <span className="truncate text-sm font-medium capitalize text-ink">{name}</span>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  {typeof check.latencyMs === 'number' ? (
                    <span className="font-mono text-xs tabular-nums text-ink-subtle">
                      {check.latencyMs} ms
                    </span>
                  ) : null}
                  <Badge tone={check.status === 'ok' ? 'success' : 'danger'}>
                    {check.status === 'ok' ? 'Operational' : 'Down'}
                  </Badge>
                </div>
              </div>
            ))}
          </CardBody>
        ) : null}
      </Card>
    </div>
  );
}

/**
 * A React Query result has three states worth showing differently; collapsing
 * them into one nested ternary inside JSX is where "loading" quietly starts
 * rendering as "broken".
 */
function stateLabel(query, { ok, failed }) {
  if (query.isPending) return '—';
  if (query.isError) return failed;
  return ok;
}

function stateTone(query) {
  if (query.isError) return 'negative';
  if (query.isSuccess) return 'positive';
  return 'default';
}

function dependencyLabel(readiness) {
  return readiness.data?.status === 'ready' ? 'All healthy' : 'Degraded';
}

function formatUptime(seconds) {
  if (typeof seconds !== 'number') return 'Unknown';
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 86_400) return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
  return `${Math.floor(seconds / 86_400)}d ${Math.floor((seconds % 86_400) / 3600)}h`;
}
