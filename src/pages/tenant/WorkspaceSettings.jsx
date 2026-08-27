import { useEffect, useState } from 'react';
import { Check, Palette } from 'lucide-react';

import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '@/components/ui/Card.jsx';
import { Field } from '@/components/ui/Field.jsx';
import { ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import { useAuth } from '@/lib/auth-context.jsx';
import { useUpdateBranding, useUpdateProfile, useWorkspace } from '@/lib/api/tenant.js';
import { FeatureGate } from '@/lib/entitlements.jsx';

/**
 * Company details and widget branding (module 12.03).
 *
 * Owner-only for writing, readable by everyone: a Developer who cannot see the
 * workspace name has a broken product, and a Developer who can change what
 * appears on the company's invoices has a governance problem.
 */
export function WorkspaceSettings() {
  const { user } = useAuth();
  const { data: workspace, isPending, error, refetch } = useWorkspace();

  const mayEdit = user?.role === 'OWNER';

  if (isPending) return <SkeletonRows rows={8} />;
  if (error) return <ErrorState error={error} onRetry={refetch} />;

  return (
    /* Narrower than the overview: these are forms, and a text field stretched
       to 1400px is one nobody can read the label of. */
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6">
      <header>
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Settings</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Your company details and how your agent looks to your customers.
        </p>
      </header>

      {!mayEdit ? (
        <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
          You can see these settings. Changing them is for Owners — company details appear on your invoices.
        </p>
      ) : null}

      <ProfileForm workspace={workspace} mayEdit={mayEdit} />

      <FeatureGate
        feature="custom_branding"
        title="Custom branding"
        description="Put your own logo and colour on the chat widget your customers see, instead of ours."
      >
        <BrandingForm workspace={workspace} mayEdit={mayEdit} />
      </FeatureGate>

      <Card>
        <CardHeader title="Workspace" description="Set when your account was created." />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <ReadOnly
            label="Workspace ID"
            value={workspace.slug}
            hint="Used in your embed code and API examples"
          />
          <ReadOnly label="Plan" value={workspace.plan?.planName ?? 'None'} />
        </CardBody>
      </Card>
    </div>
  );
}

function ProfileForm({ workspace, mayEdit }) {
  const update = useUpdateProfile();
  const [form, setForm] = useState(() => shapeOf(workspace));
  const [saved, setSaved] = useState(false);
  const [failure, setFailure] = useState(null);

  // Re-seed when the workspace changes underneath — an admin editing the
  // company name should not be silently overwritten by a stale form.
  useEffect(() => setForm(shapeOf(workspace)), [workspace]);

  const set = (key) => (event) => {
    setForm((f) => ({ ...f, [key]: event.target.value }));
    setSaved(false);
  };

  async function handleSubmit(event) {
    event.preventDefault();
    setFailure(null);
    try {
      await update.mutateAsync(form);
      setSaved(true);
    } catch (err) {
      setFailure(err.message ?? 'Could not save those details.');
    }
  }

  return (
    <Card>
      <CardHeader
        title="Company details"
        description="These appear on your invoices and on any contract we issue."
      />
      <CardBody>
        <form onSubmit={handleSubmit} className="space-y-4">
          {failure ? (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
            >
              {failure}
            </p>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Trading name"
              value={form.name}
              onChange={set('name')}
              disabled={!mayEdit}
              required
            />
            <Field
              label="Legal name"
              value={form.legalName}
              onChange={set('legalName')}
              disabled={!mayEdit}
              hint="As registered. Used on invoices."
            />
            <Field
              label="Billing email"
              type="email"
              value={form.contactEmail}
              onChange={set('contactEmail')}
              disabled={!mayEdit}
            />
            <Field
              label="Phone"
              value={form.contactPhone}
              onChange={set('contactPhone')}
              disabled={!mayEdit}
            />
            <Field
              label="Website"
              type="url"
              value={form.website}
              onChange={set('website')}
              disabled={!mayEdit}
            />
            <Field label="Industry" value={form.industry} onChange={set('industry')} disabled={!mayEdit} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Address line 1"
              value={form.addressLine1}
              onChange={set('addressLine1')}
              disabled={!mayEdit}
            />
            <Field
              label="Address line 2"
              value={form.addressLine2}
              onChange={set('addressLine2')}
              disabled={!mayEdit}
            />
            <Field label="City" value={form.city} onChange={set('city')} disabled={!mayEdit} />
            <Field label="State" value={form.state} onChange={set('state')} disabled={!mayEdit} />
            <Field
              label="Postal code"
              value={form.postalCode}
              onChange={set('postalCode')}
              disabled={!mayEdit}
            />
            <Field
              label="GSTIN"
              value={form.gstin}
              onChange={set('gstin')}
              disabled={!mayEdit}
              hint="Needed on your invoice before you can claim input tax credit"
            />
          </div>

          {mayEdit ? (
            <div className="flex items-center gap-3">
              <Button type="submit" disabled={update.isPending}>
                {update.isPending ? 'Saving…' : 'Save changes'}
              </Button>
              {saved ? (
                <span className="flex items-center gap-1 text-sm text-emerald-600">
                  <Check className="size-4" aria-hidden />
                  Saved
                </span>
              ) : null}
            </div>
          ) : null}
        </form>
      </CardBody>
    </Card>
  );
}

function BrandingForm({ workspace, mayEdit }) {
  const update = useUpdateBranding();
  const [logoUrl, setLogoUrl] = useState(workspace.branding?.logoUrl ?? '');
  const [brandColor, setBrandColor] = useState(workspace.branding?.brandColor ?? '#4F46E5');
  const [failure, setFailure] = useState(null);
  const [saved, setSaved] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setFailure(null);
    try {
      await update.mutateAsync({ logoUrl, brandColor });
      setSaved(true);
    } catch (err) {
      setFailure(err.message ?? 'Could not save your branding.');
    }
  }

  return (
    <Card>
      <CardHeader title="Widget branding" description="How the chat widget looks on your own website." />
      <CardBody>
        <form onSubmit={handleSubmit} className="space-y-4">
          {failure ? (
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              {failure}
            </p>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Logo URL"
              type="url"
              value={logoUrl}
              onChange={(e) => {
                setLogoUrl(e.target.value);
                setSaved(false);
              }}
              disabled={!mayEdit}
              hint="A square PNG or SVG works best"
            />
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">
                Brand colour
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={/^#[0-9a-fA-F]{6}$/.test(brandColor) ? brandColor : '#4F46E5'}
                  onChange={(e) => {
                    setBrandColor(e.target.value);
                    setSaved(false);
                  }}
                  disabled={!mayEdit}
                  aria-label="Brand colour"
                  className="size-9 shrink-0 cursor-pointer rounded border border-slate-200 dark:border-slate-700"
                />
                <input
                  type="text"
                  value={brandColor}
                  onChange={(e) => {
                    setBrandColor(e.target.value);
                    setSaved(false);
                  }}
                  disabled={!mayEdit}
                  placeholder="#4F46E5"
                  aria-label="Brand colour hex value"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm disabled:bg-slate-50 dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            </label>
          </div>

          {/* A preview, because a hex value tells nobody what the widget will
              look like — and the widget is what the customer's customers see. */}
          <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-700">
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-400">Preview</p>
            <div className="flex items-center gap-3">
              <span
                className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-full text-sm font-semibold text-white"
                style={{ backgroundColor: /^#[0-9a-fA-F]{6}$/.test(brandColor) ? brandColor : '#4F46E5' }}
              >
                {logoUrl ? (
                  <img src={logoUrl} alt="" className="size-full object-cover" />
                ) : (
                  <Palette className="size-4" aria-hidden />
                )}
              </span>
              <span className="rounded-2xl rounded-bl-sm bg-slate-100 px-3 py-2 text-sm text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                Hi — how can I help you today?
              </span>
            </div>
          </div>

          {mayEdit ? (
            <div className="flex items-center gap-3">
              <Button type="submit" disabled={update.isPending}>
                {update.isPending ? 'Saving…' : 'Save branding'}
              </Button>
              {saved ? (
                <span className="flex items-center gap-1 text-sm text-emerald-600">
                  <Check className="size-4" aria-hidden />
                  Saved
                </span>
              ) : null}
            </div>
          ) : null}
        </form>
      </CardBody>
    </Card>
  );
}

function ReadOnly({ label, value, hint }) {
  return (
    <div>
      <p className="text-sm font-medium text-slate-700 dark:text-slate-200">{label}</p>
      <p className="mt-1 font-mono text-sm text-slate-500">{value}</p>
      {hint ? <p className="mt-0.5 text-xs text-slate-400">{hint}</p> : null}
    </div>
  );
}

function shapeOf(workspace) {
  return {
    name: workspace.name ?? '',
    legalName: workspace.legalName ?? '',
    contactEmail: workspace.contactEmail ?? '',
    contactPhone: workspace.contactPhone ?? '',
    website: workspace.website ?? '',
    industry: workspace.industry ?? '',
    addressLine1: workspace.address?.line1 ?? '',
    addressLine2: workspace.address?.line2 ?? '',
    city: workspace.address?.city ?? '',
    state: workspace.address?.state ?? '',
    postalCode: workspace.address?.postalCode ?? '',
    gstin: workspace.gstin ?? '',
  };
}
