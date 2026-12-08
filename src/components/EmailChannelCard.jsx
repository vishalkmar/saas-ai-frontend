import { useState } from 'react';
import { AlertTriangle, Inbox, Plug, RefreshCw, Send, Unplug } from 'lucide-react';

import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '@/components/ui/Card.jsx';
import { Field, FormError } from '@/components/ui/Field.jsx';
import {
  useCheckIntegration,
  useConnectIntegration,
  useDisconnectIntegration,
  useEmailDrafts,
  useEmailSettings,
  useEmailStatus,
  usePollMailbox,
  useSendDraft,
} from '@/lib/api/integrations.js';
import { useCan } from '@/lib/permissions.js';

/**
 * The email channel setup, and the drafts it produces (module 23.06).
 *
 * ## Auto-send is presented as the decision it is
 *
 * Turning it on means the agent answers a company's support mail, in their
 * name, without anybody reading it first. That is not a checkbox to slip past
 * somebody in a settings grid, so it sits under the drafts — where they can see
 * what it would have sent — with the consequence written next to it.
 *
 * ## Every password field is write-only
 *
 * The server never returns one. A blank field means "leave what is stored
 * alone", which is what lets somebody change a hostname without finding their
 * app password again.
 */

export function EmailChannelCard({ integration, agents }) {
  // Phase 40.6: connecting needs integrations:manage; sending a draft, inbox:reply.
  const mayManage = useCan()('integrations:manage');
  const status = useEmailStatus();
  const connect = useConnectIntegration();
  const check = useCheckIntegration();
  const disconnect = useDisconnectIntegration();

  const stored = integration?.credentials ?? {};
  const live = status.data ?? {};

  const [form, setForm] = useState({
    agentId: integration?.agent?.id ?? agents[0]?.id ?? '',
    imapHost: stored.imapHost ?? '',
    imapPort: stored.imapPort ?? '993',
    imapUser: stored.imapUser ?? '',
    imapPassword: '',
    smtpHost: stored.smtpHost ?? '',
    smtpPort: stored.smtpPort ?? '587',
    smtpUser: stored.smtpUser ?? '',
    smtpPassword: '',
    fromAddress: stored.fromAddress ?? '',
    fromName: stored.fromName ?? '',
  });

  const set = (field) => (event) => setForm({ ...form, [field]: event.target.value });
  const errors = fieldErrors(connect.error);

  const submit = () => {
    const credentials = {};

    for (const [field, value] of Object.entries(form)) {
      if (field === 'agentId') continue;

      /*
       * Blank passwords are omitted rather than sent empty. An empty string
       * would overwrite a working credential with nothing, and the customer
       * cannot retype what they were never shown.
       */
      const isSecret = field === 'imapPassword' || field === 'smtpPassword';
      if (isSecret && !value.trim()) continue;
      if (value.trim()) credentials[field] = value.trim();
    }

    connect.mutate(
      { type: 'EMAIL', agentId: form.agentId, credentials },
      { onSuccess: () => setForm({ ...form, imapPassword: '', smtpPassword: '' }) },
    );
  };

  const ready = form.imapHost.trim() && form.imapUser.trim() && form.fromAddress.trim();

  return (
    <Card role="region" aria-label="Email channel">
      <CardHeader
        title="Email"
        description="Your customers write to your support address; the agent answers from your documents."
        action={<ConnectionBadge integration={integration} />}
      />

      <CardBody className="space-y-5">
        {integration?.status === 'ERROR' && integration.lastError ? (
          <FormError>{integration.lastError}</FormError>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm sm:col-span-2">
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
            label="Reply-from address"
            className="sm:col-span-2"
            value={form.fromAddress}
            onChange={set('fromAddress')}
            placeholder="support@yourcompany.com"
            hint="What your customers will see the reply come from."
            error={errors.fromAddress}
          />

          <Field
            label="Display name"
            value={form.fromName}
            onChange={set('fromName')}
            placeholder="Northwind Support"
            error={errors.fromName}
          />

          <div />

          <Field
            label="IMAP host"
            value={form.imapHost}
            onChange={set('imapHost')}
            placeholder="imap.gmail.com"
            hint="Where the mail is read from."
            error={errors.imapHost}
          />

          <Field
            label="IMAP port"
            value={form.imapPort}
            onChange={set('imapPort')}
            placeholder="993"
            // 993 is encrypted from the first byte; 143 starts plain and
            // upgrades. Getting it backwards produces a useless error.
            hint="993 for SSL, 143 for STARTTLS."
            error={errors.imapPort}
          />

          <Field
            label="IMAP username"
            value={form.imapUser}
            onChange={set('imapUser')}
            placeholder="support@yourcompany.com"
            error={errors.imapUser}
          />

          <Field
            label="IMAP password"
            type="password"
            autoComplete="off"
            value={form.imapPassword}
            onChange={set('imapPassword')}
            placeholder={integration ? 'Stored — leave blank to keep it' : 'App password'}
            hint="Gmail and Outlook need an app password, not your login one."
            error={errors.imapPassword}
          />

          <Field
            label="SMTP host"
            value={form.smtpHost}
            onChange={set('smtpHost')}
            placeholder="smtp.gmail.com"
            hint="Where replies are sent from."
            error={errors.smtpHost}
          />

          <Field
            label="SMTP port"
            value={form.smtpPort}
            onChange={set('smtpPort')}
            placeholder="587"
            hint="587 for STARTTLS, 465 for SSL."
            error={errors.smtpPort}
          />

          <Field
            label="SMTP username"
            value={form.smtpUser}
            onChange={set('smtpUser')}
            placeholder="support@yourcompany.com"
            error={errors.smtpUser}
          />

          <Field
            label="SMTP password"
            type="password"
            autoComplete="off"
            value={form.smtpPassword}
            onChange={set('smtpPassword')}
            placeholder={integration ? 'Stored — leave blank to keep it' : 'App password'}
            error={errors.smtpPassword}
          />
        </div>

        {errors.form ? <FormError>{errors.form}</FormError> : null}

        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={submit} disabled={connect.isPending || !ready || !mayManage}>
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
                disabled={disconnect.isPending || !mayManage}
              >
                <Unplug className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Disconnect
              </Button>
            </>
          ) : null}
        </div>

        {integration?.status === 'CONNECTED' ? <Drafts autoSend={live.autoSend} mayManage={mayManage} /> : null}
      </CardBody>
    </Card>
  );
}

// =============================================================================

/**
 * The review queue, and the switch that empties it (module 23.03).
 *
 * The switch sits under the drafts on purpose. Somebody deciding whether to let
 * an agent answer their support mail unsupervised should be looking at what it
 * would have sent while they decide.
 */
function Drafts({ autoSend, mayManage }) {
  const drafts = useEmailDrafts();
  const settings = useEmailSettings();
  const poll = usePollMailbox();

  const waiting = drafts.data ?? [];

  return (
    <div className="space-y-4 border-t border-line pt-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-medium text-ink">
            {autoSend ? 'Replies send automatically' : 'Replies wait for you'}
          </p>
          <p className="mt-0.5 text-sm text-ink-muted">
            {autoSend
              ? 'The agent answers on its own. It still leaves a draft when it cannot answer.'
              : `${waiting.length} ${waiting.length === 1 ? 'reply is' : 'replies are'} waiting.`}
          </p>
        </div>

        <div className="flex gap-2">
          <Button variant="ghost" size="sm" onClick={() => poll.mutate()} disabled={poll.isPending || !mayManage}>
            <Inbox className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            {poll.isPending ? 'Reading…' : 'Read now'}
          </Button>

          <Button
            variant={autoSend ? 'ghost' : 'secondary'}
            size="sm"
            onClick={() => settings.mutate({ autoSend: !autoSend })}
            disabled={settings.isPending || !mayManage}
          >
            {autoSend ? 'Review each reply instead' : 'Let it reply automatically'}
          </Button>
        </div>
      </div>

      {!autoSend ? (
        <p className="text-xs text-ink-subtle">
          <AlertTriangle className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
          Turning this on lets the agent answer your customers in your name, without anybody reading
          it first.
        </p>
      ) : null}

      {waiting.length === 0 ? (
        <p className="text-sm text-ink-muted">Nothing waiting.</p>
      ) : (
        <ul className="space-y-3">
          {waiting.map((draft) => (
            <Draft key={draft.id} draft={draft} />
          ))}
        </ul>
      )}
    </div>
  );
}

function Draft({ draft }) {
  const mayReply = useCan()('inbox:reply');
  const [body, setBody] = useState(draft.body);
  const send = useSendDraft();

  const edited = body !== draft.body;

  return (
    <li className="rounded-lg border border-line bg-surface px-3.5 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm text-ink">
          <span className="text-ink-muted">To</span> {draft.to}
        </p>
        {draft.reason ? (
          // Why it is here even with auto-send on: the agent could not answer,
          // and an email saying "I don't know" is worse than a person picking
          // the enquiry up.
          <Badge tone="warning">{reasonLabel(draft.reason)}</Badge>
        ) : null}
      </div>

      {draft.subject ? <p className="mt-0.5 text-sm text-ink-muted">{draft.subject}</p> : null}

      <textarea
        value={body}
        onChange={(event) => setBody(event.target.value)}
        rows={5}
        aria-label={`Reply to ${draft.to}`}
        className="mt-2 block w-full rounded-lg border border-line-strong bg-surface-raised px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-500/40"
      />

      {draft.citations?.length > 0 ? (
        <ul className="mt-1.5 flex flex-wrap gap-1.5">
          {draft.citations.map((citation) => (
            <li
              key={citation.chunkId}
              className="rounded-full border border-line bg-surface-sunken px-2 py-0.5 text-xs text-ink-muted"
            >
              [{citation.marker}] {citation.label}
            </li>
          ))}
        </ul>
      ) : null}

      {send.isError ? <div className="mt-2"><FormError>{send.error.message}</FormError></div> : null}

      <div className="mt-2 flex items-center gap-2">
        <Button
          size="sm"
          onClick={() => send.mutate({ id: draft.id, text: edited ? body : undefined })}
          disabled={send.isPending || send.isSuccess || !body.trim() || !mayReply}
        >
          <Send className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
          {send.isSuccess ? 'Sent' : send.isPending ? 'Sending…' : edited ? 'Send edited' : 'Send'}
        </Button>

        {edited ? <span className="text-xs text-ink-subtle">Edited</span> : null}
      </div>
    </li>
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

function reasonLabel(reason) {
  switch (reason) {
    case 'no_context':
      return 'Not in your documents';
    case 'model_declined':
      return 'Agent was unsure';
    case 'restricted_topic':
      return 'Restricted topic';
    case 'generation_failed':
      return 'Model unavailable';
    default:
      return 'Needs a look';
  }
}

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
