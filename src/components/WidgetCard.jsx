import { useEffect, useState } from 'react';
import { Check, Copy, Globe, MessageSquare, Plus, Trash2, Unplug } from 'lucide-react';

import { Button } from '@/components/ui/Button.jsx';
import { Badge } from '@/components/ui/Badge.jsx';
import { Card, CardBody, CardHeader } from '@/components/ui/Card.jsx';
import { Field, FormError } from '@/components/ui/Field.jsx';
import {
  useConfigureWidget,
  useDisableWidget,
  useWidgetSettings,
} from '@/lib/api/integrations.js';
import { useCan } from '@/lib/permissions.js';

/**
 * The chat bubble on the customer's own website (module 25.06).
 *
 * ## The snippet is the product here
 *
 * Everything else on this screen exists to produce two lines of HTML that
 * somebody pastes into their site. So the snippet is shown in full, is
 * copyable in one click, and is never hidden behind a "reveal" — the key in it
 * is public by design and ends up in their page source anyway.
 *
 * ## Changing the domains invalidates the key
 *
 * Told before the change, not after. Editing the domain list is exactly what
 * somebody does after a key has been misused, so the old key has to stop
 * working — but that also means their website goes quiet until they paste the
 * new snippet, and finding that out afterwards would be a bad afternoon.
 *
 * ## "Installed" is a fact, not a guess
 *
 * A customer who pasted the snippet into the wrong template has no way to tell
 * "not installed" from "nobody has asked anything yet". The server knows when
 * the key was last used, so the card says so plainly.
 */

export function WidgetCard({ agents }) {
  // Phase 40.6: turning the widget on, off or changing it needs integrations:manage.
  const mayManage = useCan()('integrations:manage');
  const settings = useWidgetSettings();
  const configure = useConfigureWidget();
  const disable = useDisableWidget();

  const data = settings.data;
  const configured = Boolean(data?.configured);

  const [form, setForm] = useState(null);
  const [domainDraft, setDomainDraft] = useState('');

  /*
   * The form is seeded once the settings arrive, and not on every render after.
   * Re-seeding would throw away what somebody was typing each time the query
   * refetched in the background.
   */
  useEffect(() => {
    if (!data || form) return;

    setForm({
      agentId: data.agent?.id ?? agents[0]?.id ?? '',
      allowedDomains: data.allowedDomains ?? [],
      ...data.appearance,
    });
  }, [data, form, agents]);

  if (settings.isLoading || !form) {
    return (
      <Card role="region" aria-label="Website widget">
        <CardHeader title="Website widget" />
        <CardBody>
          <p className="text-sm text-ink-muted">Loading…</p>
        </CardBody>
      </Card>
    );
  }

  const set = (field) => (event) => setForm({ ...form, [field]: event.target.value });
  const errors = fieldErrors(configure.error);

  const domainsChanged =
    configured && !sameDomains(form.allowedDomains, data.allowedDomains ?? []);

  const addDomain = () => {
    const value = domainDraft.trim();
    if (!value) return;

    // The server normalises too; doing it here as well means the list shows
    // what will actually be stored rather than what was typed.
    const cleaned = value.toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');

    if (!form.allowedDomains.includes(cleaned)) {
      setForm({ ...form, allowedDomains: [...form.allowedDomains, cleaned] });
    }
    setDomainDraft('');
  };

  const removeDomain = (domain) => {
    setForm({ ...form, allowedDomains: form.allowedDomains.filter((d) => d !== domain) });
  };

  const submit = () => {
    const { agentId, allowedDomains, ...appearance } = form;
    configure.mutate({ agentId, allowedDomains, appearance });
  };

  return (
    <Card role="region" aria-label="Website widget">
      <CardHeader
        title="Website widget"
        description="A chat bubble on your own site, answering from your agent."
        action={
          configured ? (
            <Badge tone={data.installed ? 'success' : 'warning'}>
              {data.installed ? 'Live on your site' : 'Not yet installed'}
            </Badge>
          ) : null
        }
      />

      <CardBody className="space-y-6">
        {configure.isError ? <FormError>{configure.error.message}</FormError> : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-ink">Answered by</span>
            <select
              aria-label="Answered by"
              value={form.agentId}
              onChange={set('agentId')}
              className="w-full rounded-lg border border-line-strong bg-surface-raised px-3 py-2 text-sm text-ink"
            >
              {agents.map((agent) => (
                <option key={agent.id} value={agent.id}>
                  {agent.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <DomainList
          domains={form.allowedDomains}
          draft={domainDraft}
          onDraft={setDomainDraft}
          onAdd={addDomain}
          onRemove={removeDomain}
          error={errors.allowedDomains}
          warn={domainsChanged}
        />

        <Appearance form={form} set={set} setForm={setForm} errors={errors} />

        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={submit} disabled={configure.isPending || form.allowedDomains.length === 0 || !mayManage}>
            <MessageSquare className="h-4 w-4" />
            {configured ? 'Save changes' : 'Turn on the widget'}
          </Button>

          {configured ? (
            <Button variant="ghost" onClick={() => disable.mutate()} disabled={disable.isPending || !mayManage}>
              <Unplug className="h-4 w-4" />
              Turn off
            </Button>
          ) : null}

          {configure.isSuccess ? (
            <span className="text-sm text-success">Saved.</span>
          ) : null}
        </div>

        {configured && data.publicKey ? <Snippet publicKey={data.publicKey} /> : null}
      </CardBody>
    </Card>
  );
}

// =============================================================================

function DomainList({ domains, draft, onDraft, onAdd, onRemove, error, warn }) {
  return (
    <div>
      <span className="mb-1 block text-sm font-medium text-ink">Allowed websites</span>
      <p className="mb-2 text-sm text-ink-muted">
        The widget only answers on these domains. Subdomains are included, so{' '}
        <code className="rounded bg-surface-sunken px-1">example.com</code> covers{' '}
        <code className="rounded bg-surface-sunken px-1">shop.example.com</code>.
      </p>

      <ul aria-label="Allowed websites" className="mb-2 space-y-1">
        {domains.map((domain) => (
          <li
            key={domain}
            className="flex items-center justify-between rounded-lg border border-line px-3 py-2 text-sm"
          >
            <span className="flex items-center gap-2 text-ink">
              <Globe className="h-4 w-4 text-ink-muted" />
              {domain}
            </span>
            <button
              type="button"
              aria-label={`Remove ${domain}`}
              onClick={() => onRemove(domain)}
              className="text-ink-muted hover:text-danger"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ul>

      <div className="flex gap-2">
        <input
          aria-label="Add a website"
          placeholder="example.com"
          value={draft}
          onChange={(event) => onDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              onAdd();
            }
          }}
          className="flex-1 rounded-lg border border-line-strong bg-surface-raised px-3 py-2 text-sm text-ink"
        />
        <Button variant="secondary" onClick={onAdd}>
          <Plus className="h-4 w-4" />
          Add
        </Button>
      </div>

      {error ? <FormError>{error}</FormError> : null}

      {warn ? (
        <p className="mt-2 rounded-lg bg-warning-soft px-3 py-2 text-sm text-ink">
          Changing this list issues a new key. Your current snippet will stop
          working, so paste the new one into your site afterwards.
        </p>
      ) : null}
    </div>
  );
}

function Appearance({ form, set, setForm, errors }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Title" value={form.title} onChange={set('title')} error={errors.title} />
      <Field label="Subtitle" value={form.subtitle} onChange={set('subtitle')} />
      <Field label="Greeting" value={form.greeting} onChange={set('greeting')} />
      <Field label="Placeholder" value={form.placeholder} onChange={set('placeholder')} />
      <Field label="Button label" value={form.launcherLabel} onChange={set('launcherLabel')} />

      <label className="block text-sm">
        <span className="mb-1 block font-medium text-ink">Colour</span>
        <div className="flex items-center gap-2">
          <input
            type="color"
            aria-label="Colour"
            value={form.primaryColor}
            onChange={set('primaryColor')}
            className="h-9 w-12 rounded border border-line"
          />
          <span className="text-sm text-ink-muted">{form.primaryColor}</span>
        </div>
        {errors.primaryColor ? <FormError>{errors.primaryColor}</FormError> : null}
      </label>

      <label className="block text-sm">
        <span className="mb-1 block font-medium text-ink">Position</span>
        <select
          aria-label="Position"
          value={form.position}
          onChange={set('position')}
          className="w-full rounded-lg border border-line-strong bg-surface-raised px-3 py-2 text-sm text-ink"
        >
          <option value="right">Bottom right</option>
          <option value="left">Bottom left</option>
        </select>
      </label>

      <label className="flex items-center gap-2 text-sm text-ink">
        <input
          type="checkbox"
          aria-label="Show branding"
          checked={Boolean(form.showBranding)}
          onChange={(event) => setForm({ ...form, showBranding: event.target.checked })}
        />
        Show “Powered by” on the widget
      </label>
    </div>
  );
}

/**
 * The two lines somebody pastes into their website.
 *
 * The script URL is built from this dashboard's own origin because the API is
 * served from it — the same assumption the API client makes.
 */
function Snippet({ publicKey }) {
  const [copied, setCopied] = useState(false);

  const origin = typeof window === 'undefined' ? '' : window.location.origin;
  const snippet = `<script src="${origin}/v1/widget/widget.js" data-key="${publicKey}" async></script>`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard access can be refused, and the snippet is on screen to be
      // selected by hand. Nothing is broken, so nothing is reported.
    }
  };

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <span className="text-sm font-medium text-ink">Your snippet</span>
        <Button variant="ghost" size="sm" onClick={copy}>
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          {copied ? 'Copied' : 'Copy'}
        </Button>
      </div>

      <pre className="overflow-x-auto rounded-lg bg-surface-sunken p-3 text-xs text-ink">
        <code>{snippet}</code>
      </pre>

      <p className="mt-2 text-sm text-ink-muted">
        Paste this just before <code className="rounded bg-surface-sunken px-1">&lt;/body&gt;</code> on
        every page you want the widget on. The key is safe to publish — it only
        works on the websites listed above.
      </p>
    </div>
  );
}

// =============================================================================

function sameDomains(a = [], b = []) {
  const left = [...a].sort();
  const right = [...b].sort();
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function fieldErrors(error) {
  const details = error?.details;
  if (!Array.isArray(details)) return {};

  return Object.fromEntries(
    details.map((detail) => [String(detail.path).split('.').pop(), detail.message]),
  );
}
