import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Link2, Plug, RefreshCw, Send, Unplug } from 'lucide-react';

import { DatabaseCard } from '@/components/DatabaseCard.jsx';
import { EmailChannelCard } from '@/components/EmailChannelCard.jsx';
import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '@/components/ui/Card.jsx';
import { Field, FormError } from '@/components/ui/Field.jsx';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/states.jsx';
import {
  useCheckIntegration,
  useConnectIntegration,
  useDisconnectIntegration,
  useIntegrationCatalog,
  useIntegrations,
  useWhatsappStatus,
  useWhatsappTest,
} from '@/lib/api/integrations.js';
import { useTenantOverview } from '@/lib/api/tenant.js';

/**
 * The Integrations Hub, and the WhatsApp setup inside it (modules 22.06, 22.07).
 *
 * ## Every secret field is write-only
 *
 * The server never returns a token, so these forms cannot show one back. A
 * blank field means "leave what is stored alone" and the placeholder says so —
 * which is also what lets somebody change a phone number without going back to
 * Meta to find their access token again.
 *
 * ## The 24-hour rule is explained before it is hit
 *
 * WhatsApp only allows a free-form reply within a day of the customer's last
 * message. Somebody testing a fresh connection will hit that on their first try,
 * so the screen says it up front rather than surfacing "(#131047)" afterwards.
 */

export function IntegrationsHub() {
  const overview = useTenantOverview();
  const integrations = useIntegrations();
  const catalog = useIntegrationCatalog();

  if (integrations.isLoading || catalog.isLoading) return <LoadingState label="Loading your connections…" />;
  if (integrations.isError) {
    return <ErrorState error={integrations.error} onRetry={integrations.refetch} />;
  }

  const agents = overview.data?.agents?.list ?? [];
  const connected = integrations.data ?? [];
  const whatsapp = connected.find((entry) => entry.type === 'WHATSAPP') ?? null;
  const emailChannel = connected.find((entry) => entry.type === 'EMAIL') ?? null;
  const database = connected.find((entry) => entry.type === 'DATABASE') ?? null;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold text-ink">Integrations</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Where your agent answers, besides this dashboard.
        </p>
      </header>

      {agents.length === 0 ? (
        <EmptyState
          title="No agents yet"
          description="A channel needs an agent to answer on it."
        />
      ) : (
        <>
          <WhatsappCard integration={whatsapp} agents={agents} />
          <EmailChannelCard integration={emailChannel} agents={agents} />
          <DatabaseCard integration={database} agents={agents} />
        </>
      )}

      <ComingSoon catalog={catalog.data ?? []} connected={connected} />
    </div>
  );
}

// =============================================================================

function WhatsappCard({ integration, agents }) {
  const status = useWhatsappStatus();
  const connect = useConnectIntegration();
  const check = useCheckIntegration();
  const disconnect = useDisconnectIntegration();

  const [form, setForm] = useState({
    agentId: integration?.agent?.id ?? agents[0]?.id ?? '',
    phoneNumberId: integration?.credentials?.phoneNumberId ?? '',
    accessToken: '',
    appSecret: '',
    verifyToken: '',
  });

  const set = (field) => (event) => setForm({ ...form, [field]: event.target.value });
  const errors = fieldErrors(connect.error);
  const live = status.data ?? {};

  const submit = () => {
    /*
     * Blank secrets are omitted rather than sent as empty strings. An empty
     * string would overwrite a stored token with nothing — and the customer
     * cannot retype what they were never shown.
     */
    const credentials = { phoneNumberId: form.phoneNumberId.trim() };
    for (const field of ['accessToken', 'appSecret', 'verifyToken']) {
      if (form[field].trim()) credentials[field] = form[field].trim();
    }

    connect.mutate(
      { type: 'WHATSAPP', agentId: form.agentId, credentials },
      { onSuccess: () => setForm({ ...form, accessToken: '', appSecret: '', verifyToken: '' }) },
    );
  };

  return (
    <Card role="region" aria-label="WhatsApp Business">
      <CardHeader
        title="WhatsApp Business"
        description="Your customers message your WhatsApp number; the agent answers from your documents."
        action={<ConnectionBadge integration={integration} />}
      />

      <CardBody className="space-y-5">
        {integration?.status === 'ERROR' && integration.lastError ? (
          <FormError>{integration.lastError}</FormError>
        ) : null}

        {integration?.status === 'CONNECTED' ? (
          <dl className="grid gap-3 text-sm sm:grid-cols-3">
            <Fact label="Number">{live.displayNumber ?? '—'}</Fact>
            <Fact label="Verified as">{live.verifiedName ?? '—'}</Fact>
            <Fact label="Quality">
              {/* Meta downgrades a number that gets blocked or reported, and a
                  number at RED stops being able to send at all. */}
              <QualityRating rating={live.qualityRating} />
            </Fact>
          </dl>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="block font-medium text-ink">Answered by</span>
            <select
              value={form.agentId}
              onChange={set('agentId')}
              className="mt-1.5 block w-full rounded-lg border border-line-strong bg-surface-raised px-3 py-2 text-sm text-ink"
            >
              {agents.map((agent) => (
                <option key={agent.id} value={agent.id}>
                  {agent.name}
                </option>
              ))}
            </select>
          </label>

          <Field
            label="Phone number ID"
            value={form.phoneNumberId}
            onChange={set('phoneNumberId')}
            placeholder="109876543210987"
            hint="From Meta’s WhatsApp dashboard. Not the phone number itself."
            error={errors.phoneNumberId}
          />

          <Field
            label="Access token"
            type="password"
            autoComplete="off"
            value={form.accessToken}
            onChange={set('accessToken')}
            placeholder={integration ? 'Stored — leave blank to keep it' : 'EAAG…'}
            hint="Encrypted before it is stored, and never shown again."
            error={errors.accessToken}
          />

          <Field
            label="App secret"
            type="password"
            autoComplete="off"
            value={form.appSecret}
            onChange={set('appSecret')}
            placeholder={integration ? 'Stored — leave blank to keep it' : 'From your Meta app'}
            hint="Proves an incoming message really came from Meta."
            error={errors.appSecret}
          />

          <Field
            className="sm:col-span-2"
            label="Verify token"
            type="password"
            autoComplete="off"
            value={form.verifyToken}
            onChange={set('verifyToken')}
            placeholder={integration ? 'Stored — leave blank to keep it' : 'Any phrase you choose'}
            hint="Type the same phrase into Meta when you set the webhook up."
            error={errors.verifyToken}
          />
        </div>

        <WebhookUrl url={live.webhookUrl} />

        {errors.form ? <FormError>{errors.form}</FormError> : null}

        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={submit} disabled={connect.isPending || !form.phoneNumberId.trim()}>
            <Plug className="mr-1.5 h-4 w-4" aria-hidden="true" />
            {connect.isPending ? 'Saving…' : integration ? 'Save changes' : 'Connect'}
          </Button>

          {integration ? (
            <>
              <Button
                variant="secondary"
                onClick={() => check.mutate(integration.id)}
                disabled={check.isPending}
              >
                <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden="true" />
                {check.isPending ? 'Checking…' : 'Check connection'}
              </Button>

              <Button
                variant="ghost"
                onClick={() => disconnect.mutate(integration.id)}
                disabled={disconnect.isPending}
              >
                <Unplug className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Disconnect
              </Button>
            </>
          ) : null}
        </div>

        {integration?.status === 'CONNECTED' ? <TestSend /> : null}
      </CardBody>
    </Card>
  );
}

/**
 * The URL to paste into Meta.
 *
 * One endpoint serves every customer — which tenant a message belongs to is
 * decided by the phone number inside it — so this is the same for everybody and
 * is shown rather than generated.
 */
function WebhookUrl({ url }) {
  const [copied, setCopied] = useState(false);

  /*
   * Given by the server, which builds it from its own configured public
   * address. The browser knows where the *dashboard* is, and on a real
   * deployment that is a different host from the API — guessing it here is how
   * a customer pastes a URL into Meta that resolves to nothing.
   */
  if (!url) return null;

  return (
    <div className="rounded-lg border border-line bg-surface-sunken px-3.5 py-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Callback URL</p>
      <div className="mt-1.5 flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate text-sm text-ink">{url}</code>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            navigator.clipboard?.writeText(url).then(
              () => setCopied(true),
              () => setCopied(false),
            );
          }}
        >
          <Link2 className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
          {copied ? 'Copied' : 'Copy'}
        </Button>
      </div>
      <p className="mt-1.5 text-xs text-ink-muted">
        Paste this into your Meta app’s webhook settings, with the verify token above, and
        subscribe to <strong>messages</strong>.
      </p>
    </div>
  );
}

/**
 * A test message (module 22.07).
 *
 * The 24-hour rule is stated before the button, because somebody testing a
 * fresh connection will hit it on their first attempt and the server's refusal
 * — however clearly worded — arrives after they have already been confused.
 */
function TestSend() {
  const [to, setTo] = useState('');
  const test = useWhatsappTest();

  return (
    <div className="rounded-lg border border-line bg-surface px-3.5 py-3">
      <p className="text-sm font-medium text-ink">Send a test</p>
      <p className="mt-1 text-sm text-ink-muted">
        WhatsApp does not let a business message somebody first. Message your WhatsApp number from
        the phone you want to test with, then send to it here — the window stays open for 24 hours.
      </p>

      <div className="mt-2.5 flex flex-wrap gap-2">
        <input
          value={to}
          onChange={(event) => setTo(event.target.value)}
          placeholder="+44 7700 900123"
          className="min-w-48 flex-1 rounded-lg border border-line-strong bg-surface-raised px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-brand-500/40"
        />
        <Button onClick={() => test.mutate({ to })} disabled={!to.trim() || test.isPending}>
          <Send className="mr-1.5 h-4 w-4" aria-hidden="true" />
          {test.isPending ? 'Sending…' : 'Send test'}
        </Button>
      </div>

      {test.isError ? <div className="mt-2"><FormError>{test.error.message}</FormError></div> : null}
      {test.isSuccess ? (
        <p className="mt-2 text-sm text-success">
          <CheckCircle2 className="mr-1 inline h-4 w-4" aria-hidden="true" />
          Sent. It should arrive in a moment.
        </p>
      ) : null}
    </div>
  );
}

function ConnectionBadge({ integration }) {
  if (!integration) return <Badge tone="neutral">Not connected</Badge>;

  const tones = {
    CONNECTED: 'success',
    ERROR: 'danger',
    PENDING_VERIFICATION: 'warning',
    DISCONNECTED: 'neutral',
  };

  const labels = {
    CONNECTED: 'Connected',
    ERROR: 'Needs attention',
    PENDING_VERIFICATION: 'Checking',
    DISCONNECTED: 'Disconnected',
  };

  return <Badge tone={tones[integration.status] ?? 'neutral'}>{labels[integration.status]}</Badge>;
}

function QualityRating({ rating }) {
  if (!rating) return <span className="text-ink-muted">—</span>;

  const tone = { GREEN: 'success', YELLOW: 'warning', RED: 'danger' }[rating] ?? 'neutral';
  const label = { GREEN: 'Good', YELLOW: 'Watch', RED: 'At risk' }[rating] ?? rating;

  return (
    <span className="inline-flex items-center gap-1.5">
      <Badge tone={tone}>{label}</Badge>
      {rating === 'RED' ? (
        <span className="text-xs text-danger">
          <AlertTriangle className="mr-0.5 inline h-3.5 w-3.5" aria-hidden="true" />
          Meta may stop delivery
        </span>
      ) : null}
    </span>
  );
}

function Fact({ label, children }) {
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{label}</dt>
      <dd className="mt-0.5 text-ink">{children}</dd>
    </div>
  );
}

/** The channels this build knows about but has not shipped yet. */
function ComingSoon({ catalog, connected }) {
  const shipped = new Set(catalog.map((entry) => entry.type));
  const remaining = [
    { type: 'WEBSITE_WIDGET', label: 'Website widget', phase: 'Phase 25' },
  ].filter((entry) => !shipped.has(entry.type) && !connected.some((c) => c.type === entry.type));

  if (remaining.length === 0) return null;

  return (
    <Card>
      <CardHeader title="Not yet available" />
      <CardBody>
        <ul className="space-y-2">
          {remaining.map((entry) => (
            <li key={entry.type} className="flex items-center justify-between text-sm">
              <span className="text-ink-muted">{entry.label}</span>
              <Badge tone="neutral">{entry.phase}</Badge>
            </li>
          ))}
        </ul>
      </CardBody>
    </Card>
  );
}

/** Per-field problems from the API, so each sits beside its own input. */
function fieldErrors(error) {
  if (!error) return {};

  const details = Array.isArray(error.details) ? error.details : [];
  const byField = {};

  for (const problem of details) {
    const field = problem.field ?? problem.path?.[0] ?? 'form';
    byField[field] ??= problem.message;
  }

  byField.form ??= details.length > 0 ? undefined : error.message;
  return byField;
}
