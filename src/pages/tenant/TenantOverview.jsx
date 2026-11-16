import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, Bot, Database, MessagesSquare, Users } from 'lucide-react';

import { SetupChecklist } from '@/components/SetupChecklist.jsx';
import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader, StatTile } from '@/components/ui/Card.jsx';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import { STATUS_TONES } from '@/components/ui/status-tones.js';
import { useTenantOverview, useWorkspace } from '@/lib/api/tenant.js';
import { formatDate, formatEnum, money } from '@/lib/format.js';

const QUOTA_LABEL = {
  maxAgents: 'Agents',
  maxDataSources: 'Data sources',
  maxTeamMembers: 'Team members',
  monthlyMessageQuota: 'Messages this period',
  monthlyCallMinutes: 'Voice minutes',
  storageMbQuota: 'Storage (MB)',
  monthlyReportQuota: 'Reports',
};

/**
 * The screen a customer sees most (module 12.02).
 *
 * It answers three questions in this order: **is my agent working**, **how much
 * of my plan have I used**, and **what needs my attention**. Anything that
 * served none of those would be decoration on the most-visited page in the
 * product.
 *
 * Figures that Phase 13, 20 and 29 will fill in read as real zeros today, and
 * the API says which phase owns each one — so a zero is legible as "not yet"
 * rather than as a broken query.
 */
export function TenantOverview() {
  const { data: workspace } = useWorkspace();
  const { data, isPending, error, refetch } = useTenantOverview(30);

  if (isPending) return <SkeletonRows rows={8} />;
  if (error) return <ErrorState error={error} onRetry={refetch} />;

  const needsAttention = [
    data.dataSources.failed > 0 && {
      tone: 'danger',
      text: `${data.dataSources.failed} data ${data.dataSources.failed === 1 ? 'source' : 'sources'} failed to process`,
      to: '/app/knowledge',
      cta: 'Review',
    },
    data.subscription?.cancelAtPeriodEnd && {
      tone: 'warning',
      text: `Your subscription ends on ${formatDate(data.subscription.currentPeriodEnd)}`,
      // There is no /app/billing; renewal lives on Usage & Billing (Phase 35).
      to: '/app/usage',
      cta: 'Undo',
    },
    data.subscription?.status === 'PAST_DUE' && {
      tone: 'danger',
      text: 'A payment did not go through',
      to: '/app/invoices',
      cta: 'Settle',
    },
    ...data.quotaUsage
      .filter((q) => q.warning)
      .map((q) => ({
        tone: q.exceeded ? 'danger' : 'warning',
        text: `${QUOTA_LABEL[q.key] ?? q.key}: ${q.used} of ${q.limit} used`,
        to: '/app/usage',
        cta: 'View usage',
      })),
  ].filter(Boolean);

  return (
    /* Padding narrows before the layout does: at tablet width the sidebar has
       already collapsed into the drawer, so the content gets the full screen
       and only needs enough gutter to not touch the edge. */
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-ink">
            {workspace?.name ?? 'Your workspace'}
          </h1>
          <p className="mt-1 flex items-center gap-2 text-sm text-ink-muted">
            {data.plan ? (
              <>
                <Badge tone={STATUS_TONES[data.subscription?.status] ?? 'neutral'}>
                  {formatEnum(data.subscription?.status ?? 'ACTIVE')}
                </Badge>
                <span>{data.plan.name} plan</span>
              </>
            ) : (
              'No active subscription'
            )}
          </p>
        </div>
        <Button to="/app/training" size="sm">
          Train your agent
          <ArrowRight className="size-4" aria-hidden />
        </Button>
      </header>

      {/* A new workspace's first question is "what do I do now?". The
          checklist answers it until the agent is live, then disappears. */}
      <SetupChecklist setup={data.setup} />

      {/* What needs attention leads, because it is the only part that is
          actionable. A dashboard that buries the failure under four healthy
          counters is one that gets skimmed past. */}
      {needsAttention.length > 0 ? (
        <Card>
          <CardHeader title="Needs your attention" />
          <CardBody className="space-y-2 p-0">
            <ul className="divide-y divide-line">
              {needsAttention.map((item) => (
                <li key={item.text} className="flex items-center gap-3 px-4 py-3">
                  <AlertTriangle
                    className={`size-4 shrink-0 ${item.tone === 'danger' ? 'text-danger' : 'text-warning'}`}
                    aria-hidden
                  />
                  <span className="flex-1 text-sm text-ink">{item.text}</span>
                  <Button to={item.to} size="sm" variant="secondary">
                    {item.cta}
                  </Button>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label="Agents"
          value={String(data.agents.total)}
          hint={`${data.agents.live} live · ${data.agents.draft} draft`}
        />
        <StatTile
          label="Data sources"
          value={String(data.dataSources.total)}
          hint={
            data.dataSources.failed > 0
              ? `${data.dataSources.failed} failed`
              : `${data.dataSources.indexed} indexed`
          }
          tone={data.dataSources.failed > 0 ? 'danger' : 'default'}
        />
        <StatTile
          label="Conversations"
          value={String(data.conversations.total)}
          hint={`Last ${data.windowDays} days`}
        />
        <StatTile label="Messages" value={String(data.messages)} hint={`Last ${data.windowDays} days`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Your plan"
            description={data.plan ? `${data.plan.name} — what you have used` : 'No plan assigned'}
            action={
              <Button to="/app/usage" size="sm" variant="ghost">
                Manage
              </Button>
            }
          />
          <CardBody>
            {data.quotaUsage.length === 0 ? (
              <p className="text-sm text-ink-subtle">No quotas configured on this plan.</p>
            ) : (
              <ul className="space-y-3">
                {data.quotaUsage.map((q) => (
                  <li key={q.key}>
                    <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                      <span className="text-ink">
                        {QUOTA_LABEL[q.key] ?? q.key}
                      </span>
                      <span className="tabular-nums text-ink-muted">
                        {q.unlimited ? (
                          <>
                            {q.used} <span className="text-ink-subtle">· unlimited</span>
                          </>
                        ) : (
                          `${q.used} of ${q.limit}`
                        )}
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-surface-sunken">
                      <div
                        className={`h-full rounded-full transition-[width] duration-500 ${
                          q.exceeded ? 'bg-danger' : q.warning ? 'bg-warning' : 'bg-brand-500'
                        }`}
                        /* An unlimited quota gets a flat sliver rather than a
                           full bar: a bar at 100% reads as "you are out". */
                        style={{ width: q.unlimited ? '4px' : `${q.percentUsed}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {data.currentOverage?.totalMinor > 0 ? (
              <p className="mt-4 rounded-lg border border-warning/40 bg-warning-soft p-3 text-sm text-ink">
                Overage so far this period: <strong>{money(data.currentOverage.totalMinor)}</strong>. It is
                invoiced once the period closes.
              </p>
            ) : null}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Your agents"
            description={`${data.agents.total} in this workspace`}
            action={
              <Button to="/app/training" size="sm" variant="ghost">
                Open studio
              </Button>
            }
          />
          <CardBody className="p-0">
            {data.agents.list.length === 0 ? (
              <EmptyState
                icon={Bot}
                title="No agents yet"
                description="Your first agent is created when your workspace is activated. Train it from the Training Studio."
              />
            ) : (
              <ul className="divide-y divide-line">
                {data.agents.list.map((agent) => (
                  <li key={agent.id} className="flex items-center gap-3 px-4 py-3">
                    <Bot className="size-4 shrink-0 text-ink-subtle" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-ink">
                        {agent.name}
                        {agent.isDefault ? (
                          <span className="ml-2 text-xs font-normal text-ink-subtle">default</span>
                        ) : null}
                      </p>
                      <p className="text-xs text-ink-subtle">
                        {agent.lastTrainedAt ? `Trained ${formatDate(agent.lastTrainedAt)}` : 'Never trained'}
                      </p>
                    </div>
                    <Badge tone={STATUS_TONES[agent.status] ?? 'neutral'}>{formatEnum(agent.status)}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>

      <div className="grid gap-6 sm:grid-cols-3">
        <QuickLink
          to="/app/knowledge"
          icon={Database}
          title="Data sources"
          body={`${data.dataSources.indexed} indexed, ${data.dataSources.processing} processing`}
        />
        <QuickLink
          to="/app/team"
          icon={Users}
          title="Team"
          body={`${data.usage.maxTeamMembers} ${data.usage.maxTeamMembers === 1 ? 'person' : 'people'}`}
        />
        <QuickLink
          to="/app/playground"
          icon={MessagesSquare}
          title="Playground"
          body="Try your agent before you publish it"
        />
      </div>

      {/*
        Says which phase makes each number real. Without it a zero reads as a
        broken query rather than as a feature that has not shipped — and the
        person most confused by that is the customer.
      */}
      <p className="text-xs text-ink-subtle">
        Conversation and message figures start filling in once your agent is live and answering.
      </p>
    </div>
  );
}

function QuickLink({ to, icon: Icon, title, body }) {
  return (
    <Link
      to={to}
      className="flex items-start gap-3 rounded-xl border border-line bg-surface-raised p-4 transition hover:border-line-strong hover:shadow-sm"
    >
      <Icon className="mt-0.5 size-5 shrink-0 text-ink-subtle" aria-hidden />
      <span className="min-w-0">
        <span className="block text-sm font-medium text-ink">{title}</span>
        <span className="mt-0.5 block text-xs text-ink-muted">{body}</span>
      </span>
    </Link>
  );
}
