import { Check, Minus } from 'lucide-react';
import { Fragment, useState } from 'react';

import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card } from '@/components/ui/Card.jsx';
import { ErrorState, LoadingState } from '@/components/ui/states.jsx';
import { usePricingTable } from '@/lib/api/plans.js';
import { money } from '@/lib/format.js';

/**
 * The public pricing page (module 5.06).
 *
 * Reads `/v1/plans` — the **same** source the Admin config writes — so the site
 * cannot advertise a feature the plan does not actually grant. Nothing here is
 * hardcoded, including the feature row list.
 */
export function PricingPage() {
  const [cycle, setCycle] = useState('monthly');
  const { data, isPending, isError, error, refetch } = usePricingTable();

  if (isPending) return <LoadingState className="min-h-[60vh]" label="Loading plans…" />;
  if (isError) return <ErrorState error={error} onRetry={refetch} className="min-h-[60vh]" />;

  const { plans, features, quotas } = data;
  const groups = [...new Set(features.map((f) => f.group))];

  return (
    <div className="mx-auto max-w-6xl px-6 py-16">
      <header className="text-center">
        <h1 className="text-3xl font-semibold text-ink">Pricing</h1>
        <p className="mx-auto mt-4 max-w-2xl text-ink-muted">
          Every plan includes a one-time setup fee covering initial training, integration and provisioning —
          training an agent is real work, and pricing it as a monthly toggle would under-price it for us and
          over-promise to you.
        </p>

        <div
          className="mt-8 inline-flex rounded-lg border border-line bg-surface-raised p-1"
          role="group"
          aria-label="Billing cycle"
        >
          {[
            ['monthly', 'Monthly'],
            ['yearly', 'Yearly'],
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={cycle === value}
              onClick={() => setCycle(value)}
              className={`rounded-md px-4 py-1.5 text-sm font-medium transition-colors ${
                cycle === value ? 'bg-brand-600 text-white' : 'text-ink-muted hover:text-ink'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      <div className="mt-12 grid gap-5 md:grid-cols-3">
        {plans.map((plan) => {
          const price = cycle === 'yearly' ? plan.pricing.yearlyPriceMinor : plan.pricing.monthlyPriceMinor;

          return (
            <Card key={plan.id} className="flex flex-col p-6">
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-lg font-semibold text-ink">{plan.name}</h2>
                {plan.isEnterprise ? <Badge tone="brand">Custom</Badge> : null}
              </div>

              {plan.description ? <p className="mt-2 text-sm text-ink-muted">{plan.description}</p> : null}

              <p className="mt-6">
                {plan.isEnterprise || price === 0 ? (
                  <span className="text-2xl font-semibold text-ink">Let’s talk</span>
                ) : (
                  <>
                    <span className="text-3xl font-semibold text-ink">{money(price, plan.currency)}</span>
                    <span className="text-sm text-ink-muted"> / {cycle === 'yearly' ? 'year' : 'month'}</span>
                  </>
                )}
              </p>

              {plan.pricing.setupFeeMinor > 0 ? (
                <p className="mt-1.5 text-sm text-ink-muted">
                  plus {money(plan.pricing.setupFeeMinor, plan.currency)} one-time setup
                </p>
              ) : null}

              <ul className="mt-6 flex-1 space-y-2 text-sm">
                {quotas
                  .filter((q) => plan.quotas[q.key] > 0)
                  .slice(0, 4)
                  .map((q) => (
                    <li key={q.key} className="flex items-baseline gap-2">
                      <Check className="size-4 shrink-0 translate-y-0.5 text-success" aria-hidden="true" />
                      <span className="text-ink-muted">
                        <span className="font-medium text-ink">{plan.quotas[q.key].toLocaleString()}</span>{' '}
                        {q.label.toLowerCase()}
                      </span>
                    </li>
                  ))}
              </ul>

              {/* Every call to action routes into the lead pipeline — there is
                  no self-serve signup, so a "Buy now" button would dead-end. */}
              <Button to={`/contact?plan=${plan.key}`} className="mt-6 w-full">
                Book a demo
              </Button>
            </Card>
          );
        })}
      </div>

      <section className="mt-16">
        <h2 className="text-xl font-semibold text-ink">Compare plans</h2>

        <div className="mt-6 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line">
                <th className="py-3 text-left text-xs font-medium uppercase tracking-wide text-ink-subtle">
                  Feature
                </th>
                {plans.map((plan) => (
                  <th key={plan.id} className="px-3 py-3 text-center text-sm font-semibold text-ink">
                    {plan.name}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y divide-line">
              {groups.map((group) => (
                <Fragment key={group}>
                  <tr className="bg-surface-sunken">
                    <td
                      colSpan={plans.length + 1}
                      className="px-1 py-2 text-xs font-semibold uppercase tracking-wide text-ink-subtle"
                    >
                      {group}
                    </td>
                  </tr>
                  {features
                    .filter((f) => f.group === group)
                    .map((feature) => (
                      <tr key={feature.key}>
                        <td className="py-3 pr-4">
                          <span className="text-ink">{feature.label}</span>
                          <span className="mt-0.5 block max-w-sm text-xs text-ink-subtle">
                            {feature.description}
                          </span>
                        </td>
                        {plans.map((plan) => (
                          <td key={plan.id} className="px-3 py-3 text-center">
                            {plan.features[feature.key] ? (
                              <>
                                <Check className="mx-auto size-4 text-success" aria-hidden="true" />
                                <span className="sr-only">Included</span>
                              </>
                            ) : (
                              <>
                                <Minus className="mx-auto size-4 text-ink-subtle" aria-hidden="true" />
                                <span className="sr-only">Not included</span>
                              </>
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                </Fragment>
              ))}

              <tr className="bg-surface-sunken">
                <td
                  colSpan={plans.length + 1}
                  className="px-1 py-2 text-xs font-semibold uppercase tracking-wide text-ink-subtle"
                >
                  Allowances
                </td>
              </tr>
              {quotas.map((quota) => (
                <tr key={quota.key}>
                  <td className="py-3 pr-4 text-ink">
                    {quota.label}
                    <span className="ml-1.5 text-xs text-ink-subtle">({quota.unit})</span>
                  </td>
                  {plans.map((plan) => (
                    <td key={plan.id} className="px-3 py-3 text-center tabular-nums text-ink-muted">
                      {plan.quotas[quota.key] > 0 ? plan.quotas[quota.key].toLocaleString() : '—'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-16 rounded-card border border-line bg-surface-sunken p-8 text-center">
        <h2 className="text-lg font-semibold text-ink">Going over your allowance</h2>
        <p className="mx-auto mt-3 max-w-2xl text-sm text-ink-muted">
          Nothing stops working. Usage beyond your included messages is billed at your plan’s overage rate on
          the next invoice, and you are warned in the dashboard well before you get there.
        </p>
      </section>
    </div>
  );
}
