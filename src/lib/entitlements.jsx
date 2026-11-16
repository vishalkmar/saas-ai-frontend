import { Lock } from 'lucide-react';

import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody } from '@/components/ui/Card.jsx';
import { useWorkspace } from '@/lib/api/tenant.js';

/**
 * Plan-aware UI gating (module 12.05).
 *
 * ## What gating in the UI is, and is not
 *
 * It is a **courtesy**. Showing somebody a feature their plan does not include,
 * letting them fill in the form, and then failing the request is a worse
 * experience than not showing it — but the request failing is what actually
 * enforces the plan. Every gated write is checked again on the server by
 * `assertFeature`, and that check is the boundary.
 *
 * Writing it the other way round — trusting the UI and skipping the server
 * check — is the same mistake as trusting client-side validation, and has the
 * same consequence: anybody with `curl` has the feature.
 *
 * ## Locked, not hidden
 *
 * A feature the plan does not include is shown **locked**, with what it does
 * and how to get it. Hiding it entirely means a customer never discovers the
 * reason to upgrade, and support fields "does this product do X" about a thing
 * on the pricing page.
 */

/**
 * @returns {{
 *   has: (flag: string) => boolean,
 *   quota: (key: string) => number|null,
 *   usage: (key: string) => number,
 *   plan: object|null,
 *   isLoading: boolean,
 * }}
 */
export function useEntitlements() {
  const { data: workspace, isPending } = useWorkspace();

  const features = workspace?.plan?.features ?? {};
  const quotas = workspace?.plan?.quotas ?? {};
  const usage = workspace?.usage ?? {};

  return {
    /*
     * Unknown flags are `false`, not `true`.
     *
     * A typo in a flag name should hide a feature rather than reveal one, and a
     * workspace whose plan has not loaded yet should not flash paid features
     * before hiding them again.
     */
    has: (flag) => features[flag] === true,
    /** `null` means unlimited — the schema uses `0` for that, which divides badly. */
    quota: (key) => {
      const limit = quotas[key];
      return !limit || limit <= 0 ? null : limit;
    },
    usage: (key) => usage[key] ?? 0,
    plan: workspace?.plan ?? null,
    isLoading: isPending,
  };
}

/**
 * Render children only when the plan includes `feature`; otherwise show why.
 *
 * @param {object} props
 * @param {string} props.feature
 * @param {string} props.title       what the feature is, for the locked state
 * @param {string} props.description why somebody would want it
 * @param {React.ReactNode} [props.fallback]  replaces the default locked card
 */
export function FeatureGate({ feature, title, description, fallback, children }) {
  const { has, isLoading, plan } = useEntitlements();

  /*
   * Render nothing while the plan is unknown.
   *
   * Not the children, and not the locked state: showing the feature and then
   * removing it looks broken, and showing "upgrade to unlock" to somebody who
   * already pays for it is worse than a moment of blank.
   */
  if (isLoading) return null;
  if (has(feature)) return children;
  if (fallback !== undefined) return fallback;

  return (
    <Card>
      <CardBody className="flex flex-col items-center gap-3 py-10 text-center">
        <span className="grid size-10 place-items-center rounded-full bg-slate-100 dark:bg-slate-800">
          <Lock className="size-5 text-slate-400" aria-hidden />
        </span>
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">{title}</h3>
          <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">{description}</p>
        </div>
        <p className="text-xs text-slate-400">Not included in {plan?.planName ?? 'your plan'}.</p>
        <Button to="/app/billing" size="sm" variant="secondary">
          See plans
        </Button>
      </CardBody>
    </Card>
  );
}

/**
 * A small "on this plan / not on this plan" marker for a nav item or a row.
 *
 * Deliberately not a tooltip: a lock that only explains itself on hover is one
 * that never explains itself on a touch screen.
 */
export function FeatureLock({ feature, className = '' }) {
  const { has, isLoading } = useEntitlements();

  // An array means "any of these": the Reports screen is open on a plan with
  // any one report format, not only on one with all three.
  const flags = Array.isArray(feature) ? feature : [feature];
  if (isLoading || flags.some(has)) return null;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400 ${className}`}
      title="Not included in your plan"
    >
      <Lock className="size-2.5" aria-hidden />
      Upgrade
    </span>
  );
}
