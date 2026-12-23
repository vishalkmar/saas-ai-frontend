import { Link } from 'react-router-dom';

import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '@/components/ui/Card.jsx';
import { PageHeader } from '@/components/ui/PageHeader.jsx';
import { ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import { MeterList } from '@/components/usage/UsageBits.jsx';
import { useEntitlements } from '@/lib/api/usage.js';
import { formatDate } from '@/lib/format.js';

/**
 * My plan (Phase 48.9): every limit of the workspace's plan with what is used,
 * grouped the way a person thinks about them, and what happens at each.
 * Where a limit was raised by support or an add-on, it says so.
 */
const GROUPS = [
  ['build', 'What you can build'],
  ['use', 'What you can use this month'],
  ['store', 'What you can store'],
  ['per_item', 'Per file and per request'],
];

export function MyPlanPage() {
  const entitlements = useEntitlements();

  if (entitlements.isPending) return <SkeletonRows rows={10} />;
  if (entitlements.isError) return <ErrorState error={entitlements.error} onRetry={() => entitlements.refetch()} />;

  const { plan, subscription, fallback, period, limits } = entitlements.data;
  const status = subscription?.status;

  return (
    <div className="space-y-6">
      <PageHeader
        title="My plan"
        description={`Every limit of ${plan?.name ?? 'the Free plan'}, with what you have used. Monthly limits run ${formatDate(period.start)} – ${formatDate(new Date(new Date(period.end).getTime() - 1))}.`}
        meta={
          <span className="flex flex-wrap gap-2">
            <Badge tone="neutral">{plan?.name ?? 'Free'}</Badge>
            {status ? <Badge>{status}</Badge> : null}
            {subscription?.cancelAtPeriodEnd ? <Badge tone="warning">Ends {formatDate(subscription.renewsAt)}</Badge> : null}
            {subscription?.pendingPlanId ? <Badge tone="info">Plan change at renewal</Badge> : null}
          </span>
        }
        actions={<Button to="/app/usage/plans">Change plan</Button>}
      />

      {fallback ? (
        <Card>
          <CardBody className="text-sm text-ink">
            Your workspace has no paid subscription, so the Free limits apply. <Link to="/app/usage/plans" className="text-link hover:underline">Choose a plan</Link> to raise them.
          </CardBody>
        </Card>
      ) : null}

      {GROUPS.map(([group, title]) => {
        const rows = limits.filter((limit) => limit.group === group);
        if (!rows.length) return null;
        return (
          <Card key={group}>
            <CardHeader title={title} />
            <CardBody className="py-0">
              <MeterList
                limits={rows}
                renderActions={(limit) => (
                  <>
                    {limit.source === 'override' ? <Badge tone="info">Raised by support</Badge> : null}
                    {limit.addOn ? <Badge tone="info">Includes add-ons</Badge> : null}
                    {!limit.unlimited && limit.kind !== 'per_item' ? (
                      <Link to={`/app/usage/requests?key=${limit.key}`} className="text-link hover:underline">
                        Need more?
                      </Link>
                    ) : null}
                  </>
                )}
              />
            </CardBody>
          </Card>
        );
      })}
    </div>
  );
}
