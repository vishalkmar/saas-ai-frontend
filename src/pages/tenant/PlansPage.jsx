import { AlertTriangle, Check } from 'lucide-react';
import { useState } from 'react';

import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card } from '@/components/ui/Card.jsx';
import { Dialog } from '@/components/ui/Dialog.jsx';
import { FormError } from '@/components/ui/Field.jsx';
import { PageHeader } from '@/components/ui/PageHeader.jsx';
import { useToast } from '@/components/ui/feedback.jsx';
import { ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import { useBuyAddOn, useCancelAddOn, useStartCheckout, useWorkspaceAddOns } from '@/lib/api/checkout.js';
import { usePricingTable } from '@/lib/api/plans.js';
import { useEntitlements } from '@/lib/api/usage.js';
import { money } from '@/lib/format.js';
import { formatLimit } from '@/lib/format-usage.js';
import { useCan } from '@/lib/permissions.js';
import { safeHref } from '@/lib/safe-url.js';

/**
 * Choose a plan (Phase 48.8).
 *
 * Upgrading opens Cashfree's hosted checkout; the plan changes once the payment
 * is confirmed. A cheaper plan starts at the next renewal, and if what the
 * workspace already has would not fit it, the dialog says which limits, before
 * anything is changed.
 */
const HIGHLIGHTS = ['ai_agents', 'messages_per_period', 'storage_bytes', 'bots', 'team_members', 'call_minutes_per_period'];
const monthlyEquivalent = (plan) => plan.pricing.monthlyPriceMinor || Math.round(plan.pricing.yearlyPriceMinor / 12);

export function PlansPage() {
  const table = usePricingTable();
  const entitlements = useEntitlements();
  const checkout = useStartCheckout();
  const toast = useToast();
  const mayBuy = useCan()('billing:manage');
  const [cycle, setCycle] = useState('MONTHLY');
  const [chosen, setChosen] = useState(null);

  if (table.isPending || entitlements.isPending) return <SkeletonRows rows={6} />;
  if (table.isError) return <ErrorState error={table.error} onRetry={() => table.refetch()} />;
  if (entitlements.isError) return <ErrorState error={entitlements.error} onRetry={() => entitlements.refetch()} />;

  const { plans, limits: catalogue = [] } = table.data;
  const currentKey = entitlements.data.plan?.key;
  const current = plans.find((plan) => plan.key === currentKey);
  const usedByKey = Object.fromEntries(entitlements.data.limits.map((limit) => [limit.key, limit.used]));
  const definition = (key) => catalogue.find((limit) => limit.key === key);

  const direction = (plan) => {
    if (!current) return 'upgrade';
    return monthlyEquivalent(plan) >= monthlyEquivalent(current) ? 'upgrade' : 'downgrade';
  };

  /** Limits the workspace already uses more of than `plan` allows. */
  const wouldExceed = (plan) =>
    catalogue
      .filter((limit) => limit.kind === 'level')
      .map((limit) => ({ limit, target: plan.limits?.[limit.key], used: usedByKey[limit.key] }))
      .filter(({ target, used }) => target && !target.unlimited && typeof used === 'number' && used > target.value);

  async function confirm() {
    try {
      const result = await checkout.mutateAsync({ planId: chosen.id, billingCycle: cycle });
      if (result.data.checkoutUrl) {
        window.location.assign(safeHref(result.data.checkoutUrl));
        return;
      }
      toast.success(
        result.data.kind === 'scheduled'
          ? `You move to ${chosen.name} at your next renewal.`
          : `You are now on ${chosen.name}.`,
      );
      setChosen(null);
    } catch {
      // shown in the dialog
    }
  }

  return (
    <div>
      <PageHeader
        title="Plans"
        description="Upgrade any time; you pay the difference for the rest of this period. A cheaper plan starts at your next renewal."
        actions={
          <div className="inline-flex rounded-lg border border-line bg-surface-raised p-1" role="group" aria-label="Billing cycle">
            {[
              ['MONTHLY', 'Monthly'],
              ['YEARLY', 'Yearly'],
            ].map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={cycle === value}
                onClick={() => setCycle(value)}
                className={`rounded-md px-3 py-1 text-sm font-medium ${cycle === value ? 'bg-brand-600 text-white' : 'text-ink-muted hover:text-ink'}`}
              >
                {label}
              </button>
            ))}
          </div>
        }
      />

      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {plans.map((plan) => {
          const price = cycle === 'YEARLY' ? plan.pricing.yearlyPriceMinor : plan.pricing.monthlyPriceMinor;
          const isCurrent = plan.key === currentKey;
          return (
            <Card key={plan.id} className={`flex flex-col p-5 ${isCurrent ? 'border-brand-600' : ''}`}>
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-base font-semibold text-ink">{plan.name}</h2>
                {isCurrent ? <Badge tone="success">Your plan</Badge> : null}
              </div>
              <p className="mt-3 text-2xl font-semibold text-ink">
                {plan.isFree ? 'Free' : plan.isEnterprise ? 'Custom' : money(price, plan.currency)}
                {!plan.isFree && !plan.isEnterprise ? (
                  <span className="text-sm font-normal text-ink-muted"> / {cycle === 'YEARLY' ? 'year' : 'month'}</span>
                ) : null}
              </p>
              <ul className="mt-4 flex-1 space-y-1.5 text-sm">
                {HIGHLIGHTS.map((key) =>
                  plan.limits?.[key] && (plan.limits[key].unlimited || plan.limits[key].value > 0) ? (
                    <li key={key} className="flex items-baseline gap-2">
                      <Check className="size-4 shrink-0 translate-y-0.5 text-success" aria-hidden="true" />
                      <span className="text-ink-muted">
                        <span className="text-ink">{formatLimit(plan.limits[key], definition(key), { withOverage: false })}</span>{' '}
                        {definition(key)?.label.toLowerCase()}
                      </span>
                    </li>
                  ) : null,
                )}
              </ul>
              <div className="mt-5">
                {isCurrent ? (
                  <p className="text-sm text-ink-muted">You are on this plan.</p>
                ) : plan.isEnterprise ? (
                  <Button to={`/contact?plan=${plan.key}`} variant="secondary" className="w-full">
                    Talk to us
                  </Button>
                ) : plan.isFree ? (
                  <p className="text-sm text-ink-muted">To return to Free, cancel your plan from Billing.</p>
                ) : mayBuy ? (
                  <Button className="w-full" onClick={() => setChosen(plan)}>
                    {direction(plan) === 'upgrade' ? `Upgrade to ${plan.name}` : `Switch to ${plan.name}`}
                  </Button>
                ) : (
                  <p className="text-sm text-ink-muted">Ask an owner to change the plan.</p>
                )}
              </div>
            </Card>
          );
        })}
      </div>

      <AddOnsSection mayBuy={mayBuy} catalogue={catalogue} />

      {chosen ? (
        <Dialog open onClose={() => setChosen(null)} title={`${direction(chosen) === 'upgrade' ? 'Upgrade' : 'Switch'} to ${chosen.name}`}>
          <div className="space-y-4 text-sm">
            {direction(chosen) === 'upgrade' ? (
              <p className="text-ink">
                {current && !current.isFree
                  ? `You pay the difference for the rest of this period now, then ${money(cycle === 'YEARLY' ? chosen.pricing.yearlyPriceMinor : chosen.pricing.monthlyPriceMinor, chosen.currency)} each ${cycle === 'YEARLY' ? 'year' : 'month'}.`
                  : `You pay ${money(cycle === 'YEARLY' ? chosen.pricing.yearlyPriceMinor : chosen.pricing.monthlyPriceMinor, chosen.currency)} now for the first ${cycle === 'YEARLY' ? 'year' : 'month'}.`}{' '}
                The new limits apply as soon as the payment is confirmed. Payment is on Cashfree&apos;s secure page.
              </p>
            ) : (
              <p className="text-ink">
                You keep {current?.name} until your next renewal, then move to {chosen.name}. Nothing is charged now.
              </p>
            )}

            {wouldExceed(chosen).length ? (
              <div className="rounded-control border border-line bg-surface-sunken p-3">
                <p className="flex items-center gap-2 font-medium text-ink">
                  <AlertTriangle className="size-4 text-warning" aria-hidden="true" />
                  You already have more than {chosen.name} allows
                </p>
                <ul className="mt-2 space-y-1 text-ink-muted">
                  {wouldExceed(chosen).map(({ limit, target, used }) => (
                    <li key={limit.key}>
                      {limit.label}: you have {formatLimit({ value: used, unlimited: false }, limit)}, {chosen.name} allows{' '}
                      {formatLimit(target, limit, { withOverage: false })}.
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-ink-muted">Nothing is deleted. You will not be able to add more until you are under the limit.</p>
              </div>
            ) : null}

            {checkout.isError ? <FormError>{checkout.error.message}</FormError> : null}

            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setChosen(null)}>
                Not now
              </Button>
              <Button onClick={confirm} disabled={checkout.isPending}>
                {checkout.isPending ? 'One moment…' : direction(chosen) === 'upgrade' ? 'Continue to payment' : `Switch at renewal`}
              </Button>
            </div>
          </div>
        </Dialog>
      ) : null}
    </div>
  );
}

/** Phase 48.15: extra room without changing plan. */
function AddOnsSection({ mayBuy, catalogue }) {
  const addOns = useWorkspaceAddOns();
  const buy = useBuyAddOn();
  const cancel = useCancelAddOn();
  const toast = useToast();
  if (addOns.isPending || addOns.isError || !addOns.data?.available || (!addOns.data.available.length && !addOns.data.owned.length)) return null;
  const unitOf = (key) => catalogue.find((limit) => limit.key === key)?.unit;

  async function purchase(addOn) {
    try {
      const result = await buy.mutateAsync({ addOnId: addOn.id, quantity: 1 });
      if (result.data.checkoutUrl) window.location.assign(safeHref(result.data.checkoutUrl));
      else toast.success(`${addOn.name} added.`);
    } catch (error) {
      toast.error(error.message, { error });
    }
  }

  return (
    <section className="mt-10" aria-labelledby="add-ons-heading">
      <h2 id="add-ons-heading" className="text-lg font-semibold text-ink">
        Add-ons
      </h2>
      <p className="mt-1 text-sm text-ink-muted">More room on your current plan, billed monthly with it. Cancel any time; it stays until your renewal.</p>
      {addOns.data.owned.length ? (
        <ul className="mt-4 divide-y divide-line rounded-card border border-line">
          {addOns.data.owned.map((row) => (
            <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
              <span className="text-ink">
                {row.addOn.name}
                {row.quantity > 1 ? ` × ${row.quantity}` : ''}
                {row.endsAt ? <span className="ml-2 text-xs text-ink-muted">ends {new Date(row.endsAt).toLocaleDateString('en-IN')}</span> : null}
              </span>
              {mayBuy && !row.endsAt ? (
                <Button size="sm" variant="ghost" onClick={() => cancel.mutate(row.id, { onSuccess: () => toast.success(`${row.addOn.name} will stop at your renewal.`) })}>
                  Cancel at renewal
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {addOns.data.available.map((addOn) => (
          <Card key={addOn.id} className="flex items-center justify-between gap-3 p-4">
            <div className="min-w-0">
              <p className="text-sm font-medium text-ink">{addOn.name}</p>
              <p className="text-xs text-ink-muted">
                +{formatLimit({ value: addOn.amount, unlimited: false }, { unit: unitOf(addOn.limitKey) })} {addOn.limitLabel.toLowerCase()} · {money(addOn.priceMinor, addOn.currency)} / month
              </p>
            </div>
            {mayBuy ? (
              <Button size="sm" variant="secondary" onClick={() => purchase(addOn)} disabled={buy.isPending}>
                Add
              </Button>
            ) : null}
          </Card>
        ))}
      </div>
    </section>
  );
}
