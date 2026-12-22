import { AlertTriangle, Check, Minus, Plus, Save } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '@/components/ui/Card.jsx';
import { Field, FormError } from '@/components/ui/Field.jsx';
import { EmptyState, ErrorState, SkeletonRows, Spinner } from '@/components/ui/states.jsx';
import {
  useAdminPlans,
  useCashfreeStatus,
  useCreatePlan,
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
  const [creating, setCreating] = useState(false);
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
            <Button size="sm" onClick={() => setCreating((open) => !open)}>
              <Plus className="size-4" aria-hidden="true" />
              New plan
            </Button>
          ) : null}
        </div>
      </header>

      {creating ? <NewPlanForm onDone={() => setCreating(false)} /> : null}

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
  const update = useUpdatePlanPricing(plan.id);
  const mayEdit = useCan()('plans:update_pricing');
  const current = plan.currentVersion;

  const initial = useMemo(
    () => ({
      monthlyPriceMinor: current?.pricing.monthlyPriceMinor ?? 0,
      yearlyPriceMinor: current?.pricing.yearlyPriceMinor ?? 0,
      setupFeeMinor: current?.pricing.setupFeeMinor ?? 0,
      overagePer1kMessagesMinor: current?.pricing.overagePer1kMessagesMinor ?? 0,
      overagePerCallMinuteMinor: current?.pricing.overagePerCallMinuteMinor ?? 0,
    }),
    [current],
  );

  const [draft, setDraft] = useState(initial);
  useEffect(() => setDraft(initial), [initial]);

  const dirty = Object.keys(initial).some((k) => Number(draft[k]) !== Number(initial[k]));

  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-ink">{plan.name}</h2>
          <p className="text-xs text-ink-subtle">
            <code>{plan.key}</code> · v{current?.version ?? '—'}
          </p>
        </div>
        {plan.isEnterprise ? <Badge tone="brand">Enterprise</Badge> : null}
      </div>

      <div className="mt-4 space-y-3">
        {[
          ['monthlyPriceMinor', 'Monthly'],
          ['yearlyPriceMinor', 'Yearly'],
          ['setupFeeMinor', 'Setup fee'],
          ['overagePer1kMessagesMinor', 'Overage / 1k msgs'],
          // 2026-12-21: 0 means the calling agent stops when the plan's minutes are used.
          ['overagePerCallMinuteMinor', 'Extra call minute'],
        ].map(([key, label]) => (
          <label key={key} className="flex items-center justify-between gap-3 text-sm">
            <span className="text-ink-muted">{label}</span>
            <span className="flex items-center gap-1.5">
              <span className="text-xs text-ink-subtle">₹</span>
              <input
                type="number"
                min="0"
                step={key === 'overagePerCallMinuteMinor' ? '0.01' : '1'}
                // Entered in rupees, stored in paise. The conversion happens
                // here and nowhere else, because getting it wrong is a
                // hundred-fold pricing error.
                // A minute costs a few rupees, so its paise matter.
                value={
                  draft[key] === ''
                    ? ''
                    : key === 'overagePerCallMinuteMinor'
                      ? (draft[key] ?? 0) / 100
                      : Math.round((draft[key] ?? 0) / 100)
                }
                readOnly={!mayEdit}
                // Empty while being retyped, not a stubborn 0 in front of every digit.
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    [key]: e.target.value === '' ? '' : Math.round(Number(e.target.value) * 100),
                  }))
                }
                className="h-8 w-28 rounded border border-line-strong bg-surface-raised px-2 text-right text-sm tabular-nums text-ink focus:outline-none focus:ring-2 focus:ring-brand-500/40"
              />
            </span>
          </label>
        ))}
      </div>

      {dirty && mayEdit ? (
        <div className="mt-4 flex items-center gap-2">
          <Button
            size="sm"
            disabled={update.isPending}
            onClick={() =>
              update.mutate({
                pricing: Object.fromEntries(Object.entries(draft).map(([k, v]) => [k, Number(v) || 0])),
              })
            }
          >
            {update.isPending ? <Spinner className="size-4" /> : <Save className="size-4" />}
            Save
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setDraft(initial)}>
            Reset
          </Button>
        </div>
      ) : (
        <p className="mt-4 text-xs text-ink-subtle">
          {money(current?.pricing.monthlyPriceMinor ?? 0, plan.currency)} / month
        </p>
      )}

      {update.isError ? (
        <div className="mt-3">
          <FormError>{update.error.message}</FormError>
        </div>
      ) : null}
    </Card>
  );
}

function NewPlanForm({ onDone }) {
  const create = useCreatePlan();
  const [form, setForm] = useState({ key: '', name: '', monthly: '', yearly: '', setup: '' });

  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

  return (
    <Card className="mt-5 p-5">
      <CardHeader
        title="New plan"
        description="Every flag starts off. Turn on what this tier includes from the matrix below."
      />
      <CardBody className="px-0 pb-0">
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={async (event) => {
            event.preventDefault();
            await create.mutateAsync({
              key: form.key,
              name: form.name,
              pricing: {
                monthlyPriceMinor: Math.round(Number(form.monthly || 0) * 100),
                yearlyPriceMinor: Math.round(Number(form.yearly || 0) * 100),
                setupFeeMinor: Math.round(Number(form.setup || 0) * 100),
              },
            });
            onDone();
          }}
        >
          <div className="sm:col-span-2">
            <FormError>{create.error?.message}</FormError>
          </div>

          <Field
            label="Key"
            required
            value={form.key}
            onChange={set('key')}
            placeholder="growth"
            hint="Permanent. Used by code and by Cashfree — renaming it later is a migration."
          />
          <Field label="Name" required value={form.name} onChange={set('name')} placeholder="Growth" />
          <Field label="Monthly price (₹)" type="number" value={form.monthly} onChange={set('monthly')} />
          <Field label="Yearly price (₹)" type="number" value={form.yearly} onChange={set('yearly')} />
          <Field label="Setup fee (₹)" type="number" value={form.setup} onChange={set('setup')} />

          <div className="flex items-end gap-2">
            <Button type="submit" disabled={create.isPending || !form.key || !form.name}>
              {create.isPending ? <Spinner className="size-4" /> : null}
              Create plan
            </Button>
            <Button type="button" variant="ghost" onClick={onDone}>
              Cancel
            </Button>
          </div>
        </form>

        <p className="mt-4 flex items-start gap-2 text-xs text-ink-subtle">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          Creating a plan mirrors it into Cashfree. If the gateway is unreachable the plan is still saved —
          the sync is retried on the next edit.
        </p>
      </CardBody>
    </Card>
  );
}
