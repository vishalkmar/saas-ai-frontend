import { Check } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '@/components/ui/Card.jsx';
import { Field, FormError } from '@/components/ui/Field.jsx';
import { PageHeader } from '@/components/ui/PageHeader.jsx';
import { Select } from '@/components/ui/Select.jsx';
import { useToast } from '@/components/ui/feedback.jsx';
import { ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import {
  useAdminPlans,
  useCreatePlan,
  useFeatureRegistry,
  usePlan,
  useUpdatePlan,
  useUpdatePlanPricing,
} from '@/lib/api/plans.js';
import { formatDate, money } from '@/lib/format.js';
import { useCan } from '@/lib/permissions.js';

/**
 * The plan builder (Phase 48.6): one plan, in five steps, with the pricing card
 * it produces always in view.
 *
 * Basics → Price → Limits → Features → Review. Publishing a plan that people
 * are on creates a new version: they keep their terms, new subscribers get the
 * new ones. The server checks everything again; this form only says earlier.
 */

const STEPS = ['Basics', 'Price', 'Limits', 'Features', 'Review'];
const GROUPS = [
  ['build', 'What they can build'],
  ['use', 'What they can use each month'],
  ['store', 'What they can store'],
  ['per_item', 'Per file and per request'],
];
const MODES = [
  { value: 'HARD', label: 'Stops at the limit' },
  { value: 'OVERAGE', label: 'Billed past the limit' },
  { value: 'SOFT', label: 'Warns only' },
];
const MB = 1_048_576;
const GB = 1024 * MB;
const KEY_PATTERN = /^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/;

const rupees = (minor) => (minor ? String(minor / 100) : '0');
const minor = (value) => Math.round(Number(value || 0) * 100);

/** A limit from the API, as the form edits it. */
function toFormLimit(limit, definition) {
  const bytes = definition?.unit === 'bytes';
  const inGb = bytes && limit.value >= GB && limit.value % GB === 0;
  return {
    unlimited: Boolean(limit.unlimited),
    value: String(bytes ? limit.value / (inGb ? GB : MB) : limit.value),
    size: bytes ? (inGb ? 'GB' : 'MB') : null,
    mode: limit.mode ?? 'HARD',
    price: rupees(limit.overagePriceMinor),
    overageUnit: String(limit.overageUnit ?? 1),
  };
}

/** The form's limit, as the API takes it. */
function toApiLimit(key, form) {
  const multiplier = form.size === 'GB' ? GB : form.size === 'MB' ? MB : 1;
  return {
    key,
    unlimited: form.unlimited,
    value: form.unlimited ? 0 : Math.round(Number(form.value || 0) * multiplier),
    mode: form.mode,
    overagePriceMinor: form.mode === 'OVERAGE' ? minor(form.price) : 0,
    overageUnit: Math.max(1, Math.round(Number(form.overageUnit || 1))),
  };
}

function describe(form, definition) {
  if (form.unlimited) return 'Unlimited';
  const value = Number(form.value || 0);
  const unit = form.size ?? (definition?.unit === 'count' ? '' : definition?.unit?.replace('_', ' ') ?? '');
  const base = `${value.toLocaleString('en-IN')}${unit ? ` ${unit}` : ''}`;
  if (form.mode === 'OVERAGE') return `${base}, then ₹${form.price} per ${Number(form.overageUnit).toLocaleString('en-IN')}`;
  if (form.mode === 'SOFT') return `${base} (warns)`;
  return base;
}

function initialForm(plan, catalogue) {
  const version = plan?.currentVersion;
  const limits = Object.fromEntries(
    catalogue.map((definition) => {
      const current = version?.limits?.find((limit) => limit.key === definition.key);
      return [definition.key, toFormLimit(current ?? { value: 0, unlimited: true, mode: 'HARD' }, definition)];
    }),
  );
  return {
    key: plan?.key ?? '',
    name: plan?.name ?? '',
    description: plan?.description ?? '',
    isPublic: plan?.isPublic ?? true,
    isActive: plan?.isActive ?? true,
    sortOrder: String(plan?.sortOrder ?? 0),
    monthly: rupees(version?.pricing?.monthlyPriceMinor),
    yearly: rupees(version?.pricing?.yearlyPriceMinor),
    setup: rupees(version?.pricing?.setupFeeMinor),
    trialDays: String(version?.pricing?.trialDays ?? 0),
    features: { ...(version?.features ?? {}) },
    limits,
  };
}

function problemsOf(form, isNew) {
  const problems = {};
  if (isNew && !KEY_PATTERN.test(form.key)) problems.key = 'Use 3–60 lowercase letters, numbers and hyphens.';
  if (!form.name.trim()) problems.name = 'Give the plan a name.';
  const monthly = Number(form.monthly || 0);
  const yearly = Number(form.yearly || 0);
  if (monthly < 0 || yearly < 0 || Number(form.setup || 0) < 0) problems.monthly = 'Prices cannot be negative.';
  if (monthly > 0 && yearly > monthly * 12) problems.yearly = 'A year cannot cost more than twelve months.';
  const free = monthly === 0 && yearly === 0;
  for (const [key, limit] of Object.entries(form.limits)) {
    if (!limit.unlimited && (limit.value === '' || Number(limit.value) < 0)) problems[`limit.${key}`] = 'Enter 0 or more.';
    if (limit.mode === 'OVERAGE' && !(Number(limit.price) > 0)) problems[`limit.${key}`] = 'Say what going over costs.';
    if (limit.mode === 'OVERAGE' && free) problems[`limit.${key}`] = 'A free plan cannot bill for going over.';
  }
  return problems;
}

const STEP_FIELDS = {
  0: ['key', 'name'],
  1: ['monthly', 'yearly'],
  2: null, // every limit.*
};

export function PlanBuilder() {
  const { id } = useParams();
  const isNew = !id || id === 'new';
  const navigate = useNavigate();
  const toast = useToast();
  const can = useCan();
  const registry = useFeatureRegistry();
  const plan = usePlan(isNew ? null : id);
  const plans = useAdminPlans();
  const create = useCreatePlan();
  const updateIdentity = useUpdatePlan(isNew ? null : id);
  const updateTerms = useUpdatePlanPricing(isNew ? null : id);

  const catalogue = useMemo(() => registry.data?.limits ?? [], [registry.data]);
  const [form, setForm] = useState(null);
  const [original, setOriginal] = useState(null);
  const [step, setStep] = useState(0);
  const [tried, setTried] = useState(false);

  useEffect(() => {
    if (!catalogue.length || form) return;
    if (isNew || plan.data) {
      const start = initialForm(isNew ? null : plan.data, catalogue);
      setForm(start);
      setOriginal(start);
    }
  }, [catalogue, plan.data, isNew, form]);

  if (registry.isPending || (!isNew && plan.isPending) || !form) return <SkeletonRows rows={8} />;
  if (registry.isError) return <ErrorState error={registry.error} onRetry={() => registry.refetch()} />;
  if (!isNew && plan.isError) return <ErrorState error={plan.error} onRetry={() => plan.refetch()} />;

  const mayEdit = isNew ? can('plans:create') : can('plans:update_pricing');
  const problems = problemsOf(form, isNew);
  const stepProblems = (index) =>
    Object.keys(problems).filter((field) =>
      STEP_FIELDS[index] === null ? field.startsWith('limit.') : (STEP_FIELDS[index] ?? []).includes(field),
    );
  const set = (patch) => setForm((current) => ({ ...current, ...patch }));
  const setLimit = (key, patch) =>
    setForm((current) => ({ ...current, limits: { ...current.limits, [key]: { ...current.limits[key], ...patch } } }));
  const shown = (field) => (tried ? problems[field] : undefined);
  const saving = create.isPending || updateIdentity.isPending || updateTerms.isPending;
  const failure = create.error ?? updateIdentity.error ?? updateTerms.error;

  const next = () => {
    if (stepProblems(step).length) {
      setTried(true);
      return;
    }
    setStep((current) => Math.min(current + 1, STEPS.length - 1));
  };

  const copyFrom = (planId) => {
    const source = plans.data?.find((candidate) => candidate.id === planId);
    if (!source) return;
    const copied = initialForm(source, catalogue);
    set({ ...copied, key: form.key, name: form.name, description: form.description });
  };

  async function publish() {
    setTried(true);
    if (Object.keys(problems).length) return;
    const pricing = {
      monthlyPriceMinor: minor(form.monthly),
      yearlyPriceMinor: minor(form.yearly),
      setupFeeMinor: minor(form.setup),
      trialDays: Math.max(0, Math.round(Number(form.trialDays || 0))),
    };
    const limits = Object.entries(form.limits).map(([key, limit]) => toApiLimit(key, limit));
    const identity = {
      name: form.name.trim(),
      description: form.description.trim() || null,
      isPublic: form.isPublic,
      isActive: form.isActive,
      sortOrder: Math.max(0, Math.round(Number(form.sortOrder || 0))),
    };
    try {
      if (isNew) {
        await create.mutateAsync({
          key: form.key,
          ...identity,
          description: identity.description ?? undefined,
          currency: 'INR',
          pricing,
          features: form.features,
          limits,
        });
      } else {
        const changedIdentity = ['name', 'description', 'isPublic', 'isActive', 'sortOrder'].some(
          (field) => String(form[field]) !== String(original[field]),
        );
        if (changedIdentity) await updateIdentity.mutateAsync(identity);
        await updateTerms.mutateAsync({ pricing, features: form.features, limits });
      }
      toast.success(isNew ? `${identity.name} is published.` : `${identity.name} is saved.`);
      navigate('/admin/plans');
    } catch {
      // Shown below the Review step from the mutation's error.
    }
  }

  const currentVersion = plan.data?.versions?.find((version) => version.isCurrent);

  return (
    <div>
      <PageHeader
        title={isNew ? 'New plan' : `Edit ${plan.data.name}`}
        description="Price, limits and features in one place. The pricing page, checkout and every limit check read this."
        back={{ to: '/admin/plans', label: 'Plans & Pricing' }}
      />

      <ol className="mb-6 flex flex-wrap gap-2" aria-label="Steps">
        {STEPS.map((label, index) => {
          const done = index < step;
          return (
            <li key={label}>
              <button
                type="button"
                onClick={() => setStep(index)}
                aria-current={index === step ? 'step' : undefined}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm ${
                  index === step
                    ? 'border-brand-600 bg-surface-sunken font-medium text-ink'
                    : 'border-line text-ink-muted hover:text-ink'
                }`}
              >
                {done ? <Check className="size-3.5" aria-hidden="true" /> : <span aria-hidden="true">{index + 1}.</span>}
                {label}
                {stepProblems(index).length && tried ? <span className="sr-only">(needs attention)</span> : null}
              </button>
            </li>
          );
        })}
      </ol>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-6">
          {step === 0 ? (
            <Card>
              <CardHeader title="Basics" description="How the plan is named and where it shows." />
              <CardBody className="grid gap-4 sm:grid-cols-2">
                <Field
                  label="Key"
                  value={form.key}
                  onChange={(event) => set({ key: event.target.value.toLowerCase() })}
                  hint={isNew ? 'Used in links and the API. It cannot change after publishing.' : 'Fixed once published.'}
                  disabled={!isNew}
                  error={shown('key')}
                />
                <Field label="Name" value={form.name} onChange={(event) => set({ name: event.target.value })} error={shown('name')} />
                <Field
                  className="sm:col-span-2"
                  label="Description"
                  value={form.description}
                  onChange={(event) => set({ description: event.target.value })}
                  hint="One line on the pricing card."
                />
                <Field
                  label="Order on the pricing page"
                  type="number"
                  min="0"
                  value={form.sortOrder}
                  onChange={(event) => set({ sortOrder: event.target.value })}
                />
                <div className="space-y-2 text-sm">
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={form.isPublic} onChange={(event) => set({ isPublic: event.target.checked })} />
                    Show on the pricing page
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={form.isActive} onChange={(event) => set({ isActive: event.target.checked })} />
                    Open to new subscribers
                  </label>
                </div>
                {isNew && plans.data?.length ? (
                  <Select
                    className="sm:col-span-2"
                    label="Start from an existing plan"
                    value=""
                    onChange={(event) => copyFrom(event.target.value)}
                    options={[
                      { value: '', label: 'Start empty' },
                      ...plans.data.map((candidate) => ({ value: candidate.id, label: `Copy ${candidate.name}` })),
                    ]}
                  />
                ) : null}
              </CardBody>
            </Card>
          ) : null}

          {step === 1 ? (
            <Card>
              <CardHeader title="Price" description="In rupees. A plan with no monthly and no yearly price is free." />
              <CardBody className="grid gap-4 sm:grid-cols-2">
                <Field label="Monthly price (₹)" type="number" min="0" step="1" value={form.monthly} onChange={(event) => set({ monthly: event.target.value })} error={shown('monthly')} />
                <Field
                  label="Yearly price (₹)"
                  type="number"
                  min="0"
                  step="1"
                  value={form.yearly}
                  onChange={(event) => set({ yearly: event.target.value })}
                  error={shown('yearly')}
                  hint={
                    Number(form.monthly) > 0 && Number(form.yearly) > 0
                      ? `Saves ${Math.max(0, Math.round((1 - Number(form.yearly) / (Number(form.monthly) * 12)) * 100))}% against paying monthly.`
                      : undefined
                  }
                />
                <Field label="Setup fee (₹)" type="number" min="0" step="1" value={form.setup} onChange={(event) => set({ setup: event.target.value })} />
                <Field label="Trial days" type="number" min="0" value={form.trialDays} onChange={(event) => set({ trialDays: event.target.value })} />
              </CardBody>
            </Card>
          ) : null}

          {step === 2
            ? GROUPS.map(([group, title]) => (
                <Card key={group}>
                  <CardHeader title={title} />
                  <CardBody className="divide-y divide-line p-0">
                    {catalogue
                      .filter((definition) => definition.group === group)
                      .map((definition) => (
                        <LimitRow
                          key={definition.key}
                          definition={definition}
                          limit={form.limits[definition.key]}
                          error={shown(`limit.${definition.key}`)}
                          onChange={(patch) => setLimit(definition.key, patch)}
                        />
                      ))}
                  </CardBody>
                </Card>
              ))
            : null}

          {step === 3 ? (
            <Card>
              <CardHeader title="Features" description="Switched on for everyone on this plan." />
              <CardBody className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                {(registry.data?.features ?? []).map((feature) => (
                  <label key={feature.key} className="flex items-start gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={form.features[feature.key] === true}
                      onChange={(event) => set({ features: { ...form.features, [feature.key]: event.target.checked } })}
                    />
                    <span>
                      <span className="font-medium text-ink">{feature.label}</span>
                      <span className="block text-xs text-ink-muted">{feature.description}</span>
                    </span>
                  </label>
                ))}
              </CardBody>
            </Card>
          ) : null}

          {step === 4 ? (
            <Review
              form={form}
              original={isNew ? null : original}
              catalogue={catalogue}
              registry={registry.data}
              currentVersion={currentVersion}
              problems={problems}
            />
          ) : null}

          {failure ? <FormError>{failure.message}</FormError> : null}

          <div className="flex flex-wrap gap-2">
            {step > 0 ? (
              <Button variant="secondary" onClick={() => setStep(step - 1)}>
                Back
              </Button>
            ) : null}
            {step < STEPS.length - 1 ? (
              <Button onClick={next}>Next: {STEPS[step + 1]}</Button>
            ) : mayEdit ? (
              <Button onClick={publish} disabled={saving}>
                {saving ? 'Saving…' : isNew ? 'Publish plan' : 'Save plan'}
              </Button>
            ) : (
              <p className="text-sm text-ink-muted">You can look, but your role cannot change plans.</p>
            )}
          </div>

          {!isNew && plan.data?.versions?.length ? <VersionHistory versions={plan.data.versions} /> : null}
        </div>

        <aside className="lg:sticky lg:top-6 lg:self-start" aria-label="Pricing card preview">
          <PlanPreview form={form} catalogue={catalogue} />
        </aside>
      </div>
    </div>
  );
}

function LimitRow({ definition, limit, error, onChange }) {
  const bytes = definition.unit === 'bytes';
  return (
    <div className="grid gap-3 px-5 py-4 md:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
      <div className="min-w-0">
        <p className="text-sm font-medium text-ink">{definition.label}</p>
        <p className="text-xs text-ink-muted">{definition.help}</p>
      </div>
      <div className="flex min-w-0 flex-wrap items-end gap-3">
        <label className="flex items-center gap-2 pb-2 text-sm">
          <input type="checkbox" checked={limit.unlimited} onChange={(event) => onChange({ unlimited: event.target.checked })} />
          Unlimited
        </label>
        {!limit.unlimited ? (
          <>
            <Field
              className="w-32"
              label="Limit"
              type="number"
              min="0"
              value={limit.value}
              onChange={(event) => onChange({ value: event.target.value })}
              error={error}
            />
            {bytes ? (
              <Select
                className="w-24"
                label="Size"
                value={limit.size}
                onChange={(event) => onChange({ size: event.target.value })}
                options={[
                  { value: 'MB', label: 'MB' },
                  { value: 'GB', label: 'GB' },
                ]}
              />
            ) : null}
            <Select
              className="w-52"
              label="At the limit"
              value={limit.mode}
              onChange={(event) => onChange({ mode: event.target.value })}
              options={MODES}
            />
            {limit.mode === 'OVERAGE' ? (
              <>
                <Field className="w-28" label="Price (₹)" type="number" min="0" value={limit.price} onChange={(event) => onChange({ price: event.target.value })} />
                <Field className="w-28" label="Per" type="number" min="1" value={limit.overageUnit} onChange={(event) => onChange({ overageUnit: event.target.value })} />
              </>
            ) : null}
          </>
        ) : null}
      </div>
    </div>
  );
}

function PlanPreview({ form, catalogue }) {
  const monthly = Number(form.monthly || 0);
  const highlights = ['ai_agents', 'messages_per_period', 'storage_bytes', 'bots', 'team_members', 'call_minutes_per_period'];
  return (
    <Card className="p-5">
      <p className="text-xs font-medium uppercase tracking-wide text-ink-subtle">Preview</p>
      <h2 className="mt-2 text-lg font-semibold text-ink">{form.name || 'Plan name'}</h2>
      {form.description ? <p className="mt-1 text-sm text-ink-muted">{form.description}</p> : null}
      <p className="mt-4 text-3xl font-semibold text-ink">
        {monthly === 0 && Number(form.yearly || 0) === 0 ? 'Free' : money(minor(form.monthly))}
        {monthly > 0 ? <span className="text-sm font-normal text-ink-muted"> / month</span> : null}
      </p>
      {Number(form.yearly) > 0 ? <p className="text-xs text-ink-muted">{money(minor(form.yearly))} a year</p> : null}
      <ul className="mt-4 space-y-2 text-sm">
        {highlights.map((key) => {
          const definition = catalogue.find((item) => item.key === key);
          const limit = form.limits[key];
          if (!definition || !limit || (!limit.unlimited && Number(limit.value) === 0)) return null;
          return (
            <li key={key} className="flex items-start gap-2">
              <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
              <span>
                <span className="text-ink">{definition.label}:</span>{' '}
                <span className="text-ink-muted">{describe(limit, definition)}</span>
              </span>
            </li>
          );
        })}
      </ul>
      {!form.isPublic ? <Badge tone="neutral" className="mt-4">Not on the pricing page</Badge> : null}
    </Card>
  );
}

function Review({ form, original, catalogue, registry, currentVersion, problems }) {
  const changes = [];
  if (original) {
    for (const [field, label] of [
      ['name', 'Name'],
      ['description', 'Description'],
      ['monthly', 'Monthly price (₹)'],
      ['yearly', 'Yearly price (₹)'],
      ['setup', 'Setup fee (₹)'],
      ['trialDays', 'Trial days'],
      ['isPublic', 'On the pricing page'],
      ['isActive', 'Open to new subscribers'],
    ]) {
      if (String(form[field]) !== String(original[field])) changes.push([label, String(original[field]), String(form[field])]);
    }
    for (const definition of catalogue) {
      const before = describe(original.limits[definition.key], definition);
      const after = describe(form.limits[definition.key], definition);
      if (before !== after) changes.push([definition.label, before, after]);
    }
    for (const feature of registry?.features ?? []) {
      const before = original.features[feature.key] === true;
      const after = form.features[feature.key] === true;
      if (before !== after) changes.push([feature.label, before ? 'On' : 'Off', after ? 'On' : 'Off']);
    }
  }
  const open = Object.values(problems);

  return (
    <Card>
      <CardHeader title="Review" description={original ? 'What changes when you save.' : 'Check the plan before publishing it.'} />
      <CardBody className="space-y-4">
        {open.length ? (
          <FormError>
            {open.length === 1 ? open[0] : `${open.length} things need attention before publishing: ${[...new Set(open)].join(' ')}`}
          </FormError>
        ) : null}

        {original ? (
          <p className="text-sm text-ink">
            {currentVersion?.subscribers
              ? `${currentVersion.subscribers.toLocaleString('en-IN')} workspace${currentVersion.subscribers === 1 ? ' is' : 's are'} on v${currentVersion.version}. Saving creates v${currentVersion.version + 1}: they keep their terms, and new subscribers get the new ones.`
              : `Nobody is on v${currentVersion?.version ?? 1} yet, so it is updated in place.`}
          </p>
        ) : (
          <p className="text-sm text-ink">Publishing creates version 1. It can be changed later; anyone on it keeps their terms.</p>
        )}

        {original ? (
          changes.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-subtle">
                    <th className="py-2 pr-4 font-medium">What</th>
                    <th className="py-2 pr-4 font-medium">Now</th>
                    <th className="py-2 font-medium">After saving</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {changes.map(([label, before, after]) => (
                    <tr key={label}>
                      <td className="py-2 pr-4 text-ink">{label}</td>
                      <td className="py-2 pr-4 text-ink-muted">{before}</td>
                      <td className="py-2 font-medium text-ink">{after}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-ink-muted">Nothing has changed yet.</p>
          )
        ) : null}
      </CardBody>
    </Card>
  );
}

/** Prices in rupees, switches in words, everything else as given. */
function showChange(change, value) {
  if (/Minor$/.test(change.field) && typeof value === 'number') return money(value);
  if (typeof value === 'boolean') return value ? 'On' : 'Off';
  return String(value);
}

function VersionHistory({ versions }) {
  return (
    <Card>
      <CardHeader title="Version history" description="Every published version, newest first." />
      <CardBody className="p-0">
        <ol className="divide-y divide-line">
          {versions.map((version) => (
            <li key={version.id} className="px-5 py-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-ink">v{version.version}</span>
                {version.isCurrent ? <Badge tone="success">Current</Badge> : null}
                <span className="text-xs text-ink-muted">
                  {formatDate(version.effectiveFrom)} · {version.author} · {version.subscribers.toLocaleString('en-IN')} on it
                </span>
              </div>
              {version.changes.length ? (
                <ul className="mt-2 space-y-1 text-sm text-ink-muted">
                  {version.changes.slice(0, 12).map((change) => (
                    <li key={change.field}>
                      {change.label}: {showChange(change, change.before)} →{' '}
                      <span className="text-ink">{showChange(change, change.after)}</span>
                    </li>
                  ))}
                  {version.changes.length > 12 ? <li>and {version.changes.length - 12} more</li> : null}
                </ul>
              ) : (
                <p className="mt-1 text-sm text-ink-muted">{version.version === 1 ? 'First version.' : 'No priced changes.'}</p>
              )}
            </li>
          ))}
        </ol>
      </CardBody>
    </Card>
  );
}
