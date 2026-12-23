import { Check, Minus, Pencil, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';

import { AddOnsCard } from '@/components/plans/AddOnsCard.jsx';
import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardHeader } from '@/components/ui/Card.jsx';
import { EmptyState, ErrorState, SkeletonRows, Spinner } from '@/components/ui/states.jsx';
import {
  useAdminPlans,
  useCashfreeStatus,
  useFeatureRegistry,
  useUpdatePlanPricing,
} from '@/lib/api/plans.js';
import { money } from '@/lib/format.js';
import { useCan } from '@/lib/permissions.js';

/**
 * Plans & pricing configuration (module 5.08).
 *
 * The centrepiece is the feature toggle grid: plans across the top, flags down
 * the side. A matrix, not a form per plan — the question an admin is actually
 * answering is "which tier gets this?", and that is a comparison, not an edit
 * of one record.
 *
 * Rows and columns both come from the API: the flags from the backend registry,
 * so a new flag appears here with no frontend change.
 */
export function PlansConfig() {
  const plans = useAdminPlans();
  const registry = useFeatureRegistry();
  const cashfree = useCashfreeStatus();
  const can = useCan();

  if (plans.isPending || registry.isPending) return <SkeletonRows rows={6} />;
  if (plans.isError) return <ErrorState error={plans.error} onRetry={() => plans.refetch()} />;

  const features = registry.data?.features ?? [];
  const quotas = registry.data?.quotas ?? [];
  const groups = [...new Set(features.map((f) => f.group))];

  return (
    <div>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-ink">Plans &amp; Pricing</h1>
          <p className="mt-0.5 text-sm text-ink-muted">
            One source of truth: the marketing pricing page and every feature check read this.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {cashfree.data ? (
            <Badge tone={cashfree.data.reachable ? 'success' : 'danger'}>
              Cashfree {cashfree.data.reachable ? cashfree.data.environment : 'unreachable'}
            </Badge>
          ) : null}
          {can('plans:create') ? (
            <Button size="sm" to="/admin/plans/new">
              <Plus className="size-4" aria-hidden="true" />
              New plan
            </Button>
          ) : null}
        </div>
      </header>


      {plans.data.length === 0 ? (
        <Card className="mt-6">
          <EmptyState
            title="No plans configured"
            description="Create a plan before generating a contract — a contract prices itself from one."
          />
        </Card>
      ) : (
        <>
          <PricingRow plans={plans.data} />

          <Card className="mt-5 overflow-hidden">
            <CardHeader
              title="Feature matrix"
              description="Changing a plan with live subscribers creates a new version; they keep the terms they signed up on."
            />
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-line bg-surface-sunken">
                    <th className="sticky left-0 z-10 bg-surface-sunken px-4 py-2.5 text-left text-xs font-medium uppercase tracking-wide text-ink-subtle">
                      Feature
                    </th>
                    {plans.data.map((plan) => (
                      <th key={plan.id} className="px-3 py-2.5 text-center">
                        <span className="block text-sm font-semibold text-ink">{plan.name}</span>
                        <span className="block text-xs font-normal text-ink-subtle">
                          v{plan.currentVersion?.version ?? '—'}
                          {plan.isPublic ? '' : ' · private'}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody className="divide-y divide-line">
                  {groups.map((group) => (
                    <FeatureGroup
                      key={group}
                      group={group}
                      features={features.filter((f) => f.group === group)}
                      plans={plans.data}
                    />
                  ))}

                  <tr className="bg-surface-sunken">
                    <td
                      colSpan={plans.data.length + 1}
                      className="px-4 py-2 text-xs font-semibold uppercase tracking-wide text-ink-subtle"
                    >
                      Quotas
                    </td>
                  </tr>
                  {quotas.map((quota) => (
                    <tr key={quota.key}>
                      <td className="sticky left-0 z-10 bg-surface-raised px-4 py-2.5">
                        <span className="text-ink">{quota.label}</span>
                        <span className="ml-1.5 text-xs text-ink-subtle">({quota.unit})</span>
                      </td>
                      {plans.data.map((plan) => (
                        <td key={plan.id} className="px-3 py-2.5 text-center tabular-nums text-ink-muted">
                          {plan.currentVersion?.quotas?.[quota.key]?.toLocaleString() ?? '—'}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      <AddOnsCard />
    </div>
  );
}

/** One flag across every plan, each cell independently saveable. */
function FeatureGroup({ group, features, plans }) {
  return (
    <>
      <tr className="bg-surface-sunken">
        <td
          colSpan={plans.length + 1}
          className="px-4 py-2 text-xs font-semibold uppercase tracking-wide text-ink-subtle"
        >
          {group}
        </td>
      </tr>
      {features.map((feature) => (
        <tr key={feature.key}>
          <td className="sticky left-0 z-10 bg-surface-raised px-4 py-2.5">
            <span className="text-ink">{feature.label}</span>
            <span className="mt-0.5 block max-w-md text-xs text-ink-subtle">{feature.description}</span>
          </td>
          {plans.map((plan) => (
            <td key={plan.id} className="px-3 py-2.5 text-center">
              <FeatureToggle plan={plan} featureKey={feature.key} label={feature.label} />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

function FeatureToggle({ plan, featureKey, label }) {
  const enabled = plan.currentVersion?.features?.[featureKey] === true;
  const update = useUpdatePlanPricing(plan.id);
  // Features are part of a plan's priced version (Phase 40.4: hidden power, not a 403).
  const mayEdit = useCan()('plans:update_pricing');

  return (
    <button
      type="button"
      aria-pressed={enabled}
      aria-label={`${label} on ${plan.name}`}
      disabled={update.isPending || !mayEdit}
      onClick={() => update.mutate({ features: { [featureKey]: !enabled } })}
      className={`grid size-7 place-items-center rounded-md border transition-colors ${
        enabled
          ? 'border-success/40 bg-success-soft text-success'
          : 'border-line bg-surface-sunken text-ink-subtle hover:border-line-strong'
      } ${update.isPending ? 'opacity-50' : ''}`}
    >
      <ToggleIcon pending={update.isPending} enabled={enabled} />
    </button>
  );
}

function ToggleIcon({ pending, enabled }) {
  if (pending) return <Spinner className="size-3.5" />;
  if (enabled) return <Check className="size-4" aria-hidden="true" />;
  return <Minus className="size-4" aria-hidden="true" />;
}

/** Prices and overage across plans, editable inline. */
function PricingRow({ plans }) {
  return (
    <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {plans.map((plan) => (
        <PlanPricingCard key={plan.id} plan={plan} />
      ))}
    </div>
  );
}

function PlanPricingCard({ plan }) {
  const mayEdit = useCan()('plans:update_pricing');
  const current = plan.currentVersion;
  const monthly = current?.pricing.monthlyPriceMinor ?? 0;

  return (
    <Card className="flex flex-col p-5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-ink">{plan.name}</h2>
          <p className="text-xs text-ink-subtle">
            <code>{plan.key}</code> · v{current?.version ?? '—'}
            {plan.isPublic ? '' : ' · private'}
          </p>
        </div>
        {plan.isEnterprise ? <Badge tone="brand">Enterprise</Badge> : null}
      </div>

      <p className="mt-4 text-2xl font-semibold text-ink">
        {monthly === 0 && !plan.isEnterprise ? 'Free' : money(monthly, plan.currency)}
        {monthly > 0 ? <span className="text-sm font-normal text-ink-muted"> / month</span> : null}
      </p>

      <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
        <div>
          <dt className="text-xs text-ink-subtle">Subscribers</dt>
          <dd className="font-medium text-ink">{(plan.subscribers ?? 0).toLocaleString('en-IN')}</dd>
        </div>
        <div>
          <dt className="text-xs text-ink-subtle">Monthly revenue</dt>
          <dd className="font-medium text-ink">{money(plan.mrrMinor ?? 0, plan.currency)}</dd>
        </div>
      </dl>

      <div className="mt-auto pt-4">
        <Link
          to={`/admin/plans/${plan.id}`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-link hover:underline"
        >
          <Pencil className="size-4" aria-hidden="true" />
          {mayEdit ? 'Edit plan' : 'View plan'}
        </Link>
      </div>
    </Card>
  );
}

