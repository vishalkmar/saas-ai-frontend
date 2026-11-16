import { useEffect, useState } from 'react';
import { AlertTriangle, Eye, Mail, RotateCcw, Save } from 'lucide-react';

import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader, StatTile } from '@/components/ui/Card.jsx';
import { ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import { useAuth } from '@/lib/auth-context.jsx';
import {
  useEmailHealth,
  useEmailTemplate,
  useEmailTemplates,
  usePreviewEmailTemplate,
  useRevertEmailTemplate,
  useSaveEmailTemplate,
} from '@/lib/api/emails.js';
import { formatDateTime } from '@/lib/format.js';

const CATEGORY_TONE = { transactional: 'info', lifecycle: 'warning', marketing: 'neutral' };

/**
 * Email Template Manager (module 10.03).
 *
 * ## The preview is an iframe, and that is the security decision on this screen
 *
 * A template body is HTML that an admin typed. Rendering it with
 * `dangerouslySetInnerHTML` would run it inside the console, with the session
 * that is logged in — one Super Admin pasting something they were sent, and the
 * whole admin surface is compromised.
 *
 * A sandboxed iframe with no `allow-scripts` and no `allow-same-origin` renders
 * it as an email client would: markup and styles, no execution, no access to
 * anything here. The preview is also closer to the truth for it.
 */
export function EmailTemplates() {
  const [selected, setSelected] = useState(null);
  const { data: templates, isPending, error, refetch } = useEmailTemplates();
  const { data: health } = useEmailHealth();

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold text-ink">Email Templates</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Every message the platform sends. Editing one takes effect on the next send.
        </p>
      </header>

      {health ? (
        <div className="grid gap-4 sm:grid-cols-4">
          <StatTile label="Sent (7 days)" value={String(health.counts.SENT)} />
          <StatTile
            label="Failed"
            value={String(health.counts.FAILED)}
            tone={health.counts.FAILED > 0 ? 'danger' : 'default'}
            hint={`${health.failureRatePct}% of all sends`}
          />
          <StatTile label="Suppressed" value={String(health.counts.SUPPRESSED)} hint="Opted out" />
          <StatTile
            label="Awaiting retry"
            value={String(health.pendingRetries)}
            tone={health.pendingRetries > 0 ? 'warning' : 'default'}
          />
        </div>
      ) : null}

      {health && !health.providerConfigured ? (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning-soft p-3 text-sm text-ink"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            No email provider is configured, so nothing is actually being delivered. Messages are still
            rendered and logged — set <code>BREVO_API_KEY</code> to start sending.
          </span>
        </p>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <Card className="h-fit">
          <CardHeader title="Templates" description={`${templates?.length ?? 0} in total`} />
          <CardBody className="p-0">
            {isPending ? (
              <SkeletonRows rows={8} className="p-4" />
            ) : error ? (
              <ErrorState error={error} onRetry={refetch} />
            ) : (
              <ul className="divide-y divide-line">
                {templates.map((t) => (
                  <li key={t.key}>
                    <button
                      type="button"
                      onClick={() => setSelected(t.key)}
                      aria-current={selected === t.key}
                      className={`w-full px-4 py-3 text-left transition hover:bg-surface-sunken ${
                        selected === t.key ? 'bg-brand-50' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-medium text-ink">{t.name}</span>
                        <Badge tone={CATEGORY_TONE[t.category] ?? 'neutral'}>{t.category}</Badge>
                      </div>
                      <p className="mt-0.5 font-mono text-xs text-ink-subtle">{t.key}</p>
                      {t.source === 'database' ? (
                        <p className="mt-1 text-xs text-link">
                          Edited · v{t.version}
                        </p>
                      ) : null}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>

        {selected ? (
          <TemplateEditor templateKey={selected} />
        ) : (
          <Card>
            <CardBody className="flex min-h-64 items-center justify-center text-center">
              <div>
                <Mail className="mx-auto size-8 text-ink-subtle" aria-hidden />
                <p className="mt-3 text-sm text-ink-muted">Pick a template to read, preview or edit it.</p>
              </div>
            </CardBody>
          </Card>
        )}
      </div>
    </div>
  );
}

function TemplateEditor({ templateKey }) {
  const { user } = useAuth();
  const { data, isPending, error, refetch } = useEmailTemplate(templateKey);
  const save = useSaveEmailTemplate(templateKey);
  const revert = useRevertEmailTemplate(templateKey);
  const preview = usePreviewEmailTemplate(templateKey);

  const [draft, setDraft] = useState(null);
  const [failure, setFailure] = useState(null);

  const mayEdit = user?.role === 'SUPER_ADMIN';

  // Reset the draft whenever a different template is opened, so edits cannot
  // leak from one template into another.
  useEffect(() => {
    setDraft(null);
    setFailure(null);
    preview.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the template, not the mutation object
  }, [templateKey, data?.version]);

  if (isPending) return <SkeletonRows rows={10} />;
  if (error) return <ErrorState error={error} onRetry={refetch} />;

  const current = draft ?? { subject: data.subject, htmlBody: data.htmlBody };
  const dirty = draft !== null && (draft.subject !== data.subject || draft.htmlBody !== data.htmlBody);

  const update = (patch) => setDraft({ ...current, ...patch });

  async function handlePreview() {
    setFailure(null);
    try {
      await preview.mutateAsync(dirty ? { draft: current } : {});
    } catch (err) {
      setFailure(err.message ?? 'Could not render that preview.');
    }
  }

  async function handleSave() {
    setFailure(null);
    try {
      await save.mutateAsync(current);
      setDraft(null);
    } catch (err) {
      setFailure(err.message ?? 'Could not save that template.');
    }
  }

  async function handleRevert() {
    setFailure(null);
    try {
      await revert.mutateAsync('Reverted to the shipped default from the admin console');
      setDraft(null);
    } catch (err) {
      setFailure(err.message ?? 'Could not revert that template.');
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title={data.name}
          description={data.description}
          action={
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={handlePreview} disabled={preview.isPending}>
                <Eye className="size-3.5" aria-hidden />
                {preview.isPending ? 'Rendering…' : 'Preview'}
              </Button>
              {mayEdit && data.source === 'database' ? (
                <Button size="sm" variant="secondary" onClick={handleRevert} disabled={revert.isPending}>
                  <RotateCcw className="size-3.5" aria-hidden />
                  Revert to default
                </Button>
              ) : null}
              {mayEdit ? (
                <Button size="sm" onClick={handleSave} disabled={!dirty || save.isPending}>
                  <Save className="size-3.5" aria-hidden />
                  {save.isPending ? 'Saving…' : 'Save as new version'}
                </Button>
              ) : null}
            </div>
          }
        />
        <CardBody className="space-y-4">
          {failure ? (
            <p
              role="alert"
              className="rounded-lg border border-danger/30 bg-danger-soft p-3 text-sm text-danger"
            >
              {failure}
            </p>
          ) : null}

          {!mayEdit ? (
            <p className="rounded-lg border border-line bg-surface-sunken p-3 text-sm text-ink-muted">
              You can read and preview templates. Editing is Super Admin only — these go out over the
              company&rsquo;s name to every customer.
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Badge tone={CATEGORY_TONE[data.category] ?? 'neutral'}>{data.category}</Badge>
            <span className="font-mono text-ink-subtle">{data.key}</span>
            <span className="text-ink-subtle">
              {data.source === 'database'
                ? `Version ${data.version} · edited ${formatDateTime(data.versions[0]?.createdAt)}`
                : 'Shipped default — never edited'}
            </span>
          </div>

          <label className="block">
            <span className="mb-1 block text-sm font-medium text-ink">Subject</span>
            <input
              type="text"
              value={current.subject}
              onChange={(e) => update({ subject: e.target.value })}
              readOnly={!mayEdit}
              className="w-full rounded-lg border border-line px-3 py-2 text-sm read-only:bg-surface-sunken"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-sm font-medium text-ink">Body</span>
            <textarea
              value={current.htmlBody}
              onChange={(e) => update({ htmlBody: e.target.value })}
              readOnly={!mayEdit}
              rows={16}
              spellCheck={false}
              className="w-full rounded-lg border border-line p-3 font-mono text-xs leading-relaxed read-only:bg-surface-sunken"
            />
          </label>

          <div>
            <p className="mb-1 text-sm font-medium text-ink">
              Variables this template uses
            </p>
            <div className="flex flex-wrap gap-1.5">
              {data.variables.length === 0 ? (
                <span className="text-sm text-ink-subtle">None</span>
              ) : (
                data.variables.map((v) => (
                  <code
                    key={v}
                    className="rounded bg-surface-sunken px-1.5 py-0.5 font-mono text-xs text-ink-muted"
                  >
                    {`{{${v}}}`}
                  </code>
                ))
              )}
            </div>
            <p className="mt-2 text-xs text-ink-subtle">
              A missing variable renders empty rather than failing the send. URLs must go through{' '}
              <code className="font-mono">{'{{safeUrl x}}'}</code> — see{' '}
              <code className="font-mono">docs/emails.md</code>.
            </p>
          </div>
        </CardBody>
      </Card>

      {preview.data ? <PreviewPane preview={preview.data.data} /> : null}

      {data.versions.length > 0 ? (
        <Card>
          <CardHeader
            title="Version history"
            description="Kept so a past send can always be reconstructed."
          />
          <CardBody className="p-0">
            <ul className="divide-y divide-line text-sm">
              {data.versions.map((v) => (
                <li key={v.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <span className="text-ink-muted">
                    v{v.version} · {v.subject}
                  </span>
                  <span className="flex items-center gap-2 text-xs text-ink-subtle">
                    {formatDateTime(v.createdAt)}
                    {v.isActive ? <Badge tone="success">Live</Badge> : null}
                  </span>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      ) : null}
    </div>
  );
}

function PreviewPane({ preview }) {
  const [tab, setTab] = useState('html');

  return (
    <Card>
      <CardHeader
        title="Preview"
        description={preview.subject}
        action={
          <div className="flex gap-1 rounded-lg bg-surface-sunken p-0.5">
            {['html', 'text'].map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                aria-pressed={tab === t}
                className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                  tab === t
                    ? 'bg-surface-raised text-ink shadow-sm'
                    : 'text-ink-muted'
                }`}
              >
                {t === 'html' ? 'HTML' : 'Plain text'}
              </button>
            ))}
          </div>
        }
      />
      <CardBody>
        {tab === 'html' ? (
          /*
            `sandbox` with neither `allow-scripts` nor `allow-same-origin`.
            The body is HTML an admin typed; rendering it inline would run it
            with the console's session. This renders it the way an email client
            would — markup and styles, nothing executable.
          */
          <iframe
            title={`Preview of ${preview.key}`}
            srcDoc={preview.html}
            sandbox=""
            className="h-[520px] w-full rounded-lg border border-line bg-surface-raised"
          />
        ) : (
          <pre className="max-h-[520px] overflow-auto whitespace-pre-wrap rounded-lg border border-line bg-surface-sunken p-4 font-mono text-xs leading-relaxed text-ink">
            {preview.text}
          </pre>
        )}
        <p className="mt-3 text-xs text-ink-subtle">
          Rendered with sample data through the same code that sends. Never a real customer.
        </p>
      </CardBody>
    </Card>
  );
}
