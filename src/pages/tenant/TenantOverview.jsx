import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, Bot, Database, MessagesSquare, Users } from 'lucide-react';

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
      to: '/app/billing',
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
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">
            {workspace?.name ?? 'Your workspace'}
          </h1>
          <p className="mt-1 flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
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

      {/* What needs attention leads, because it is the only part that is
          actionable. A dashboard that buries the failure under four healthy
          counters is one that gets skimmed past. */}
      {needsAttention.length > 0 ? (
        <Card>
          <CardHeader title="Needs your attention" />
          <CardBody className="space-y-2 p-0">
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {needsAttention.map((item) => (
                <li key={item.text} className="flex items-center gap-3 px-4 py-3">
                  <AlertTriangle
                    className={`size-4 shrink-0 ${item.tone === 'danger' ? 'text-red-500' : 'text-amber-500'}`}
                    aria-hidden
                  />
                  <span className="flex-1 text-sm text-slate-700 dark:text-slate-200">{item.text}</span>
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
              <Button to="/app/billing" size="sm" variant="ghost">
                Manage
              </Button>
            }
          />
          <CardBody>
            {data.quotaUsage.length === 0 ? (
              <p className="text-sm text-slate-400">No quotas configured on this plan.</p>
            ) : (
              <ul className="space-y-3">
                {data.quotaUsage.map((q) => (
                  <li key={q.key}>
                    <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                      <span className="text-slate-700 dark:text-slate-200">
                        {QUOTA_LABEL[q.key] ?? q.key}
                      </span>
                      <span className="tabular-nums text-slate-500">
                        {q.unlimited ? (
                          <>
                            {q.used} <span className="text-slate-400">· unlimited</span>
                          </>
                        ) : (
                          `${q.used} of ${q.limit}`
                        )}
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className={`h-full rounded-full transition-[width] duration-500 ${
                          q.exceeded ? 'bg-red-500' : q.warning ? 'bg-amber-500' : 'bg-indigo-500'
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
              <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-100">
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
                description="Your first agent is created when your workspace is activated. Train it from the AI Training Studio."
              />
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.agents.list.map((agent) => (
                  <li key={agent.id} className="flex items-center gap-3 px-4 py-3">
                    <Bot className="size-4 shrink-0 text-slate-400" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-900 dark:text-white">
                        {agent.name}
                        {agent.isDefault ? (
                          <span className="ml-2 text-xs font-normal text-slate-400">default</span>
                        ) : null}
                      </p>
                      <p className="text-xs text-slate-400">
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
      <p className="text-xs text-slate-400">
        Conversation and message figures start filling in once your agent is live and answering.
      </p>
    </div>
  );
}

function QuickLink({ to, icon: Icon, title, body }) {
  return (
    <Link
      to={to}
      className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 transition hover:border-slate-300 hover:shadow-sm dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-600"
    >
      <Icon className="mt-0.5 size-5 shrink-0 text-slate-400" aria-hidden />
      <span className="min-w-0">
        <span className="block text-sm font-medium text-slate-900 dark:text-white">{title}</span>
        <span className="mt-0.5 block text-xs text-slate-500">{body}</span>
      </span>
    </Link>
  );
}
