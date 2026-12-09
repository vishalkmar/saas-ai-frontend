import { useState } from 'react';
import { AlertTriangle, ArrowRight, CheckCircle2, Link2, Plug, RefreshCw, Send, Unplug } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';

import { DatabaseCard } from '@/components/DatabaseCard.jsx';
import { EmailChannelCard } from '@/components/EmailChannelCard.jsx';
import { COMING_SOON, GROUPS, INTEGRATIONS } from '@/components/integrations/catalog.js';
import { WebhooksPanel } from '@/components/integrations/WebhooksPanel.jsx';
import { WidgetCard } from '@/components/WidgetCard.jsx';
import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '@/components/ui/Card.jsx';
import { Dialog } from '@/components/ui/Dialog.jsx';
import { useConfirm } from '@/components/ui/feedback.jsx';
import { Field, FormError } from '@/components/ui/Field.jsx';
import { PageHeader } from '@/components/ui/PageHeader.jsx';
import { Select } from '@/components/ui/Select.jsx';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/states.jsx';
import {
  useCheckIntegration,
  useConnectIntegration,
  useDisconnectIntegration,
  useIntegrationCatalog,
  useIntegrations,
  useWhatsappStatus,
  useWhatsappTest,
  useWidgetSettings,
} from '@/lib/api/integrations.js';
import { useTenantOverview } from '@/lib/api/tenant.js';
import { useWebhookEndpoints } from '@/lib/api/webhooks.js';
import { FeatureGate, useEntitlements } from '@/lib/entitlements.jsx';
import { useCan } from '@/lib/permissions.js';
import { safeHref } from '@/lib/safe-url.js';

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
  const widget = useWidgetSettings();
  const webhooks = useWebhookEndpoints();
  const { has, isLoading: planLoading } = useEntitlements();
  const [params, setParams] = useSearchParams();

  if (integrations.isLoading || catalog.isLoading) return <LoadingState label="Loading your connections…" />;
  if (integrations.isError) {
    return <ErrorState error={integrations.error} onRetry={integrations.refetch} />;
  }

  const agents = overview.data?.agents?.list ?? [];
  const connected = integrations.data ?? [];
  const byType = (type) => connected.find((entry) => entry.type === type) ?? null;
  const whatsapp = byType('WHATSAPP');
  const emailChannel = byType('EMAIL');
  const database = byType('DATABASE');
  const telegram = byType('TELEGRAM');

  /** One status per tile, from what the API says is connected. */
  const status = {
    whatsapp: integrationStatus(whatsapp),
    email: integrationStatus(emailChannel),
    database: integrationStatus(database),
    telegram: integrationStatus(telegram),
    widget: widget.data?.publicKey
      ? widget.data.installed
        ? { tone: 'success', label: 'Live on your site' }
        : { tone: 'warning', label: 'Set up, not installed' }
      : null,
    webhooks: (() => {
      const active = (webhooks.data ?? []).filter((endpoint) => endpoint.isActive).length;
      return active ? { tone: 'success', label: `${active} active` } : null;
    })(),
    api: null,
  };

  const open = INTEGRATIONS.find((item) => item.key === params.get('connect')) ?? null;
  const show = (key) => setParams(key ? { connect: key } : {}, { replace: false });

  const forms = {
    whatsapp: <WhatsappCard integration={whatsapp} agents={agents} />,
    email: <EmailChannelCard integration={emailChannel} agents={agents} />,
    database: <DatabaseCard integration={database} agents={agents} />,
    telegram: <TelegramCard integration={telegram} agents={agents} />,
    widget: <WidgetCard agents={agents} />,
    webhooks: <WebhooksPanel />,
  };

  const connectedCount = Object.values(status).filter((value) => value?.tone === 'success').length;

  return (
    <div className="space-y-8">
      <PageHeader
        className="mb-0"
        title="Integrations"
        description="Connect the places your customers talk to you, the data your agent may read, and the systems that should hear about it. Open any card to set it up here."
        meta={connectedCount ? <Badge tone="success">{connectedCount} connected</Badge> : null}
      />

      {agents.length === 0 ? (
        <Card>
          <EmptyState
            icon={Plug}
            title="Create an agent first"
            description="Every channel needs an agent to answer on it. Your first agent is created when your workspace is activated."
          />
        </Card>
      ) : null}

      {GROUPS.map((group) => (
        <section key={group.key} aria-labelledby={`group-${group.key}`} className="space-y-3">
          <div>
            <h2 id={`group-${group.key}`} className="text-base font-semibold text-ink">
              {group.title}
            </h2>
            <p className="text-sm text-ink-muted">{group.description}</p>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {INTEGRATIONS.filter((item) => item.group === group.key).map((item) => (
              <li key={item.key}>
                <Tile
                  item={item}
                  status={status[item.key]}
                  locked={!planLoading && item.feature ? !has(item.feature) : false}
                  onOpen={() => show(item.key)}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}

      <section aria-labelledby="group-soon" className="space-y-3">
        <div>
          <h2 id="group-soon" className="text-base font-semibold text-ink">
            Coming soon
          </h2>
          <p className="text-sm text-ink-muted">Planned, not built yet. Ask Support if one matters to you.</p>
        </div>
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {COMING_SOON.map((item) => (
            <li key={item.key}>
              <div className="flex h-full flex-col gap-3 rounded-card border border-dashed border-line bg-surface p-5">
                <div className="flex items-center gap-3">
                  <span className="grid size-10 place-items-center rounded-lg bg-surface-sunken text-ink-muted">
                    <item.icon className="size-5" aria-hidden="true" />
                  </span>
                  <span className="font-medium text-ink">{item.name}</span>
                  <Badge tone="warning" className="ml-auto">
                    Coming soon
                  </Badge>
                </div>
                <p className="text-sm text-ink-muted">{item.description}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <Dialog
        open={Boolean(open)}
        onClose={() => show(null)}
        side="right"
        size="lg"
        title={open?.name ?? ''}
        description={open?.description}
      >
        {open ? (
          <div className="space-y-6">
            <HowItWorks item={open} />
            {open.feature && !planLoading && !has(open.feature) ? (
              <FeatureGate
                feature={open.feature}
                title={`${open.name} is not in your plan`}
                description="Upgrade to connect it. Everything you see above is what it would do."
              />
            ) : agents.length === 0 && open.key !== 'webhooks' ? (
              <EmptyState title="Create an agent first" description="This needs an agent to answer on it." />
            ) : (
              (forms[open.key] ?? null)
            )}
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}

function integrationStatus(integration) {
  if (!integration) return null;
  if (integration.status === 'CONNECTED') return { tone: 'success', label: 'Connected' };
  if (integration.status === 'ERROR') return { tone: 'danger', label: 'Needs attention' };
  return { tone: 'neutral', label: 'Not connected' };
}

/** One integration, as a card that opens its setup (or links to its page). */
function Tile({ item, status, locked, onOpen }) {
  const body = (
    <>
      <div className="flex items-start gap-3">
        <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${item.tone}`}>
          <item.icon className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-ink">{item.name}</span>
            {locked ? <Badge tone="neutral">Upgrade</Badge> : null}
            {!locked && status ? <Badge tone={status.tone}>{status.label}</Badge> : null}
          </span>
          <span className="mt-1 block text-sm text-ink-muted">{item.description}</span>
        </div>
      </div>
      <span className="mt-auto inline-flex items-center gap-1 text-sm font-medium text-link">
        {item.to ? 'Open' : status?.tone === 'success' ? 'Manage' : 'Connect'}
        <ArrowRight className="size-4" aria-hidden="true" />
      </span>
    </>
  );

  const className =
    'flex h-full w-full flex-col gap-4 rounded-card border border-line bg-surface-raised p-5 text-left shadow-sm transition hover:border-brand-300 hover:shadow-md focus-visible:border-brand-500';

  return item.to ? (
    <Link to={item.to} className={className}>
      {body}
    </Link>
  ) : (
    <button type="button" onClick={onOpen} className={className} aria-haspopup="dialog">
      {body}
    </button>
  );
}

/** What connecting does, before the form that does it. */
function HowItWorks({ item }) {
  return (
    <div className="space-y-4 rounded-card border border-line bg-surface-sunken p-4">
      <div>
        <h3 className="text-sm font-semibold text-ink">How it works once connected</h3>
        <ol className="mt-2 space-y-2">
          {item.how.map((step, index) => (
            <li key={step} className="flex gap-3 text-sm text-ink">
              <span
                className="grid size-5 shrink-0 place-items-center rounded-full bg-brand-600 text-xs font-semibold text-white"
                aria-hidden="true"
              >
                {index + 1}
              </span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      </div>
      <p className="text-sm text-ink-muted">
        <span className="font-medium text-ink">You will need: </span>
        {item.needs}
      </p>
    </div>
  );
}

// =============================================================================

function WhatsappCard({ integration, agents }) {
  const mayManage = useCan()('integrations:manage');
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
          {mayManage ? (
            <Button onClick={submit} disabled={connect.isPending || !form.phoneNumberId.trim()}>
              <Plug className="mr-1.5 h-4 w-4" aria-hidden="true" />
              {connect.isPending ? 'Saving…' : integration ? 'Save changes' : 'Connect'}
            </Button>
          ) : null}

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

              {mayManage ? (
                <Button
                  variant="ghost"
                  onClick={() => disconnect.mutate(integration.id)}
                  disabled={disconnect.isPending}
                >
                  <Unplug className="mr-1.5 h-4 w-4" aria-hidden="true" />
                  Disconnect
                </Button>
              ) : null}
            </>
          ) : null}
        </div>

        {integration?.status === 'CONNECTED' && mayManage ? <TestSend /> : null}
      </CardBody>
    </Card>
  );
}

/**
 * Telegram (2026-11-18). One field: the token @BotFather gives. The server
 * derives the bot's id, makes the webhook secret, asks Telegram who the bot
 * is, and chooses webhook or polling — so the form is as short as the setup.
 */
function TelegramCard({ integration, agents }) {
  const mayManage = useCan()('integrations:manage');
  const connect = useConnectIntegration();
  const check = useCheckIntegration();
  const disconnect = useDisconnectIntegration();
  const confirm = useConfirm();

  const [agentId, setAgentId] = useState(integration?.agent?.id ?? agents[0]?.id ?? '');
  const [botToken, setBotToken] = useState('');
  const errors = fieldErrors(connect.error);
  const config = integration?.config ?? {};
  const connected = integration?.status === 'CONNECTED';

  const submit = () => {
    /*
     * Blank means "keep the stored token". The API needs at least one field,
     * so a re-save with only a new agent sends the bot id — public, already
     * stored, and changing nothing.
     */
    const credentials = botToken.trim()
      ? { botToken: botToken.trim() }
      : integration?.credentials?.botId
        ? { botId: integration.credentials.botId }
        : null;
    if (!credentials) return;
    connect.mutate({ type: 'TELEGRAM', agentId, credentials }, { onSuccess: () => setBotToken('') });
  };

  return (
    <Card role="region" aria-label="Telegram">
      <CardHeader
        title="Telegram"
        description="People message your Telegram bot; the agent answers from your documents."
        action={<ConnectionBadge integration={integration} />}
      />
      <CardBody className="space-y-5">
        {integration?.status === 'ERROR' && integration.lastError ? (
          <FormError>Telegram said: {integration.lastError}</FormError>
        ) : null}

        {connected ? (
          <dl className="grid gap-3 text-sm sm:grid-cols-3">
            <Fact label="Bot">
              {config.link ? (
                <a
                  href={safeHref(config.link, { allow: ['https:'] })}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="text-link underline"
                >
                  @{config.botUsername}
                </a>
              ) : (
                '—'
              )}
            </Fact>
            <Fact label="Name">{config.botName ?? '—'}</Fact>
            <Fact label="Messages arrive">
              {config.mode === 'webhook' ? 'Instantly (webhook)' : 'Every few seconds (polling)'}
            </Fact>
          </dl>
        ) : (
          <ol className="space-y-1.5 rounded-lg border border-line p-4 text-sm text-ink">
            <li>
              1. In Telegram, open{' '}
              <a
                href="https://t.me/BotFather"
                target="_blank"
                rel="noreferrer noopener"
                className="text-link underline"
              >
                @BotFather
              </a>{' '}
              and send <code>/newbot</code>.
            </li>
            <li>2. Choose a name, and a username ending in “bot” (for example acme_help_bot).</li>
            <li>3. BotFather replies with a token. Paste it below — that is all.</li>
          </ol>
        )}

        {connected && config.mode === 'polling' ? (
          <p className="rounded-lg bg-info-soft px-3 py-2 text-sm text-ink">
            This server has no public HTTPS address, so it fetches new messages every few seconds. That is
            fine for trying it out; in production Telegram pushes them instantly.
          </p>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Answered by"
            value={agentId}
            onChange={(event) => setAgentId(event.target.value)}
            options={agents.map((agent) => ({ value: agent.id, label: agent.name }))}
          />
          <Field
            label="Bot token"
            type="password"
            autoComplete="off"
            value={botToken}
            onChange={(event) => setBotToken(event.target.value)}
            placeholder={integration ? 'Stored — leave blank to keep it' : '123456789:AAH…'}
            hint="From @BotFather. Encrypted before it is stored, and never shown again."
            error={errors.botToken}
          />
        </div>

        {errors.form ? <FormError>{errors.form}</FormError> : null}

        <div className="flex flex-wrap items-center gap-2">
          {mayManage ? (
            <Button onClick={submit} disabled={connect.isPending || (!integration && !botToken.trim())}>
              <Plug className="size-4" aria-hidden="true" />
              {integration ? 'Save' : 'Connect'}
            </Button>
          ) : null}
          {integration ? (
            <>
              <Button
                variant="secondary"
                onClick={() => check.mutate(integration.id)}
                disabled={check.isPending}
              >
                <RefreshCw className="size-4" aria-hidden="true" />
                Re-check
              </Button>
              {config.link ? (
                <Button variant="secondary" href={safeHref(config.link, { allow: ['https:'] })} target="_blank">
                  <Send className="size-4" aria-hidden="true" />
                  Open in Telegram
                </Button>
              ) : null}
              {mayManage ? (
                <Button
                  variant="ghost"
                  className="text-danger"
                  onClick={async () => {
                    const ok = await confirm({
                      title: 'Disconnect Telegram?',
                      description:
                        'Your agent stops answering on this bot straight away, and the stored token is deleted. Past conversations stay in the Inbox.',
                      confirmLabel: 'Disconnect',
                      destructive: true,
                    });
                    if (ok) disconnect.mutate(integration.id);
                  }}
                >
                  <Unplug className="size-4" aria-hidden="true" />
                  Disconnect
                </Button>
              ) : null}
            </>
          ) : null}
        </div>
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
        Paste this into your Meta app’s webhook settings, with the verify token above, and subscribe to{' '}
        <strong>messages</strong>.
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
        WhatsApp does not let a business message somebody first. Message your WhatsApp number from the phone
        you want to test with, then send to it here — the window stays open for 24 hours.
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

      {test.isError ? (
        <div className="mt-2">
          <FormError>{test.error.message}</FormError>
        </div>
      ) : null}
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
