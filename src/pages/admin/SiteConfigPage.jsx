import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, FileText, ImageUp, Palette, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { MarkdownEditor } from '@/components/MarkdownEditor.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '@/components/ui/Card.jsx';
import { useToast } from '@/components/ui/feedback.jsx';
import { Field, FormError } from '@/components/ui/Field.jsx';
import { PageHeader } from '@/components/ui/PageHeader.jsx';
import { ErrorState, LoadingState } from '@/components/ui/states.jsx';
import { api } from '@/lib/api-client.js';
import { applyBrandColor, siteKeys } from '@/lib/site.js';

/**
 * Site Configuration (Phase 41): what the public website says about the
 * company behind it, how to reach them, the logo, the three legal pages and
 * the brand colour every screen is built from. One section is saved at a
 * time; the rest stays as it was.
 */

const TABS = [
  { key: 'general', label: 'Company & contact', icon: Building2 },
  { key: 'logo', label: 'Logo', icon: ImageUp },
  { key: 'legal', label: 'Legal pages', icon: FileText },
  { key: 'theme', label: 'Theme', icon: Palette },
];

const PRESETS = [
  ['Olive (default)', '#4d5d2a'],
  ['Indigo', '#4f46e5'],
  ['Blue', '#2563eb'],
  ['Sky', '#0284c7'],
  ['Teal', '#0d9488'],
  ['Emerald', '#059669'],
  ['Violet', '#7c3aed'],
  ['Rose', '#e11d48'],
  ['Orange', '#ea580c'],
  ['Slate', '#334155'],
];

function useSiteAdmin() {
  return useQuery({
    queryKey: siteKeys.admin,
    queryFn: ({ signal }) => api.get('/admin/console/site', { signal }).then((payload) => payload.data),
  });
}

function useSaveSite() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ method = 'patch', path = '/admin/console/site', body }) =>
      api[method](path, body).then((payload) => payload.data),
    onSuccess: (data) => {
      client.setQueryData(siteKeys.admin, data);
      client.invalidateQueries({ queryKey: ['site'] });
    },
  });
}

export function SiteConfigPage() {
  const site = useSiteAdmin();
  const [tab, setTab] = useState('general');

  if (site.error) return <ErrorState error={site.error} onRetry={site.refetch} />;
  if (site.isLoading || !site.data) return <LoadingState label="Loading the site settings…" />;

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <PageHeader
        title="Site Configuration"
        description="What the public website shows: who you are, how to reach you, your logo, your legal pages and your brand colour."
      />

      <div
        role="tablist"
        aria-label="Site settings"
        className="flex flex-wrap gap-1 rounded-xl border border-line bg-surface-raised p-1"
      >
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={tab === item.key}
            onClick={() => setTab(item.key)}
            className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
              tab === item.key
                ? 'bg-brand-600 text-white shadow-sm'
                : 'text-ink-muted hover:bg-surface-sunken hover:text-ink'
            }`}
          >
            <item.icon className="size-4" aria-hidden="true" />
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'general' ? <GeneralTab site={site.data} /> : null}
      {tab === 'logo' ? <LogoTab site={site.data} /> : null}
      {tab === 'legal' ? <LegalTab site={site.data} /> : null}
      {tab === 'theme' ? <ThemeTab site={site.data} /> : null}
    </div>
  );
}

function useSaver(successMessage) {
  const save = useSaveSite();
  const toast = useToast();
  const run = (args) =>
    save.mutate(args, {
      onSuccess: () => toast.success(successMessage),
      onError: (error) => toast.error(error.message),
    });
  const fieldError = (path) =>
    Array.isArray(save.error?.details)
      ? save.error.details.find((detail) => String(detail.path).endsWith(path))?.message
      : undefined;
  return { save, run, fieldError };
}

function GeneralTab({ site }) {
  const [company, setCompany] = useState(site.company);
  const [contact, setContact] = useState(site.contact);
  const { save, run, fieldError } = useSaver('Company and contact details saved');
  const setC = (key) => (event) => setCompany((c) => ({ ...c, [key]: event.target.value }));
  const setK = (key) => (event) => setContact((c) => ({ ...c, [key]: event.target.value }));

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        run({ body: { company, contact } });
      }}
      className="space-y-6"
    >
      {save.isError && !Array.isArray(save.error?.details) ? (
        <FormError>{save.error.message}</FormError>
      ) : null}
      <Card>
        <CardHeader title="Company" description="Shown in the header, the footer and every page title." />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Company name"
            value={company.name}
            onChange={setC('name')}
            required
            hint="The footer says “A product by …”."
          />
          <Field label="Product name" value={company.productName} onChange={setC('productName')} required />
          <Field
            className="sm:col-span-2"
            label="Tagline"
            value={company.tagline}
            onChange={setC('tagline')}
            hint="One line under the logo in the footer."
          />
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Contact"
          description="Shown in the footer and the contact section. The contact form opens a WhatsApp chat with this number."
        />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Email"
            type="email"
            value={contact.email}
            onChange={setK('email')}
            error={fieldError('email')}
          />
          <Field label="Phone" value={contact.phone} onChange={setK('phone')} error={fieldError('phone')} />
          <Field
            label="WhatsApp number"
            value={contact.whatsapp}
            onChange={setK('whatsapp')}
            hint="Digits only, with the country code: 919540792427."
            error={fieldError('whatsapp')}
          />
          <Field
            label="Address"
            value={contact.address}
            onChange={setK('address')}
            error={fieldError('address')}
          />
        </CardBody>
      </Card>

      <div className="flex justify-end">
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </form>
  );
}

function LogoTab({ site }) {
  const input = useRef(null);
  const { save, run } = useSaver('Logo saved');
  const toast = useToast();

  const choose = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      toast.error('Choose a PNG, JPEG or WebP image.');
      return;
    }
    if (file.size > 512 * 1024) {
      toast.error('The logo must be 512 KB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () =>
      run({ method: 'put', path: '/admin/console/site/logo', body: { dataUrl: reader.result } });
    reader.readAsDataURL(file);
  };

  return (
    <Card>
      <CardHeader
        title="Logo"
        description="Shown in the website header and footer. A square or wide PNG with a transparent background looks best. PNG, JPEG or WebP, up to 512 KB."
      />
      <CardBody className="flex flex-wrap items-center gap-6">
        <div className="grid size-28 place-items-center rounded-2xl border border-dashed border-line-strong bg-surface-sunken p-3">
          {site.logoUrl ? (
            <img src={site.logoUrl} alt="Current logo" className="max-h-full max-w-full object-contain" />
          ) : (
            <span className="text-xs text-ink-subtle">No logo yet</span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            ref={input}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            onChange={choose}
            aria-label="Logo file"
          />
          <Button onClick={() => input.current?.click()} disabled={save.isPending}>
            <ImageUp className="size-4" aria-hidden="true" />
            {site.logoUrl ? 'Replace logo' : 'Upload logo'}
          </Button>
          {site.logoUrl ? (
            <Button
              variant="secondary"
              onClick={() => run({ method: 'delete', path: '/admin/console/site/logo' })}
              disabled={save.isPending}
            >
              <Trash2 className="size-4" aria-hidden="true" />
              Remove
            </Button>
          ) : null}
        </div>
      </CardBody>
    </Card>
  );
}

const LEGAL = [
  ['privacy', 'Privacy Policy', '/privacy'],
  ['terms', 'Terms and Conditions', '/terms'],
  ['refund', 'Refund Policy', '/refund'],
];

function LegalTab({ site }) {
  const [page, setPage] = useState('privacy');
  const [texts, setTexts] = useState(site.legal);
  const { save, run } = useSaver('Page saved');
  const [, title, path] = LEGAL.find(([key]) => key === page);
  const changed = texts[page] !== site.legal[page];

  return (
    <Card>
      <CardHeader
        title="Legal pages"
        description="Linked from the footer of every page. A page appears on the site once it has text."
        action={
          <a href={path} target="_blank" rel="noreferrer" className="text-sm text-link hover:underline">
            View {title.toLowerCase()} ↗
          </a>
        }
      />
      <CardBody className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {LEGAL.map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setPage(key)}
              aria-pressed={page === key}
              className={`rounded-full border px-4 py-1.5 text-sm ${
                page === key
                  ? 'border-brand-500 bg-brand-50 font-medium text-link'
                  : 'border-line text-ink-muted hover:text-ink'
              }`}
            >
              {label}
              {site.legal[key] ? '' : ' · empty'}
            </button>
          ))}
        </div>
        <MarkdownEditor
          key={page}
          label={title}
          value={texts[page] ?? ''}
          onChange={(value) => setTexts((t) => ({ ...t, [page]: value }))}
          hint="Headings, lists, bold and links are supported. What you see under Preview is what visitors see."
        />
        <div className="flex justify-end gap-2">
          <Button
            variant="secondary"
            disabled={!changed || save.isPending}
            onClick={() => setTexts((t) => ({ ...t, [page]: site.legal[page] }))}
          >
            Discard changes
          </Button>
          <Button
            disabled={!changed || save.isPending}
            onClick={() => run({ body: { legal: { [page]: texts[page] } } })}
          >
            {save.isPending ? 'Saving…' : `Save ${title}`}
          </Button>
        </div>
      </CardBody>
    </Card>
  );
}

function ThemeTab({ site }) {
  const [colour, setColour] = useState(site.theme.brandColor);
  const { save, run, fieldError } = useSaver('Theme saved — every screen uses it now');
  const valid = /^#[0-9a-fA-F]{6}$/.test(colour);

  // Preview live while choosing; put the saved colour back on leaving.
  useEffect(() => {
    if (valid) applyBrandColor(colour);
  }, [colour, valid]);
  useEffect(() => () => applyBrandColor(site.theme.brandColor), [site.theme.brandColor]);

  return (
    <Card>
      <CardHeader
        title="Brand colour"
        description="Buttons, links, highlights and the active menu item across the website, the admin console and every customer dashboard. Light and dark mode are both worked out from it."
      />
      <CardBody className="space-y-6">
        <div className="flex flex-wrap gap-3">
          {PRESETS.map(([name, hex]) => (
            <button
              key={hex}
              type="button"
              onClick={() => setColour(hex)}
              aria-label={name}
              aria-pressed={colour.toLowerCase() === hex}
              title={name}
              className={`size-10 rounded-full ring-offset-2 ring-offset-surface-raised transition ${
                colour.toLowerCase() === hex ? 'ring-2 ring-ink' : 'hover:scale-105'
              }`}
              style={{ background: hex }}
            />
          ))}
        </div>

        <div className="flex flex-wrap items-end gap-4">
          <label className="block">
            <span className="block text-sm font-medium text-ink">Pick any colour</span>
            <input
              type="color"
              value={valid ? colour : '#4f46e5'}
              onChange={(event) => setColour(event.target.value)}
              className="mt-1.5 h-10 w-20 cursor-pointer rounded-lg border border-line bg-surface-raised"
            />
          </label>
          <Field
            label="Hex"
            value={colour}
            onChange={(event) => setColour(event.target.value.trim())}
            error={valid ? fieldError('brandColor') : 'Use a six-digit hex colour, like #4F46E5'}
            className="w-40"
          />
        </div>

        <div className="rounded-2xl border border-line bg-surface p-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-link">Preview</p>
          <h3 className="mt-2 text-xl font-semibold text-ink">Your brand, everywhere</h3>
          <p className="mt-1 text-sm text-ink-muted">
            A{' '}
            <a className="text-link underline" href="#preview">
              link
            </a>
            , a button and a highlight, as visitors will see them.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button type="button">Primary button</Button>
            <Button type="button" variant="secondary">
              Secondary
            </Button>
            <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-medium text-link">
              Highlight
            </span>
          </div>
          <div className="mt-5 flex overflow-hidden rounded-lg">
            {['50', '100', '300', '500', '600', '700', '900'].map((step) => (
              <div
                key={step}
                className="h-8 flex-1"
                style={{ background: `var(--color-brand-${step})` }}
                title={`brand-${step}`}
              />
            ))}
          </div>
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setColour('#4d5d2a')} disabled={save.isPending}>
            Back to default
          </Button>
          <Button
            onClick={() => run({ body: { theme: { brandColor: colour.toLowerCase() } } })}
            disabled={
              !valid || save.isPending || colour.toLowerCase() === site.theme.brandColor.toLowerCase()
            }
          >
            {save.isPending ? 'Saving…' : 'Save theme'}
          </Button>
        </div>
      </CardBody>
    </Card>
  );
}
