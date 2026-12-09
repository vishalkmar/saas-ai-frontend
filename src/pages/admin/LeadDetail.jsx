import { ArrowLeft, Building2, Mail, MessageSquarePlus, Phone, UserCheck } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';

import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '@/components/ui/Card.jsx';
import { FormError } from '@/components/ui/Field.jsx';
import { EmptyState, ErrorState, LoadingState, Spinner } from '@/components/ui/states.jsx';
import { useAddNote, useConvertLead, useLead } from '@/lib/api/leads.js';
import { useCan } from '@/lib/permissions.js';
import { safeHref } from '@/lib/safe-url.js';

/**
 * Lead detail: the working view for one prospect (module 3.03).
 *
 * Notes and the activity timeline are shown side by side rather than merged.
 * They answer different questions — "what do I know about this account?" versus
 * "what has been done to it, by whom, and when?" — and interleaving them buries
 * a salesperson's own notes under a wall of system events.
 */
export function LeadDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: lead, isPending, isError, error, refetch } = useLead(id);

  const [note, setNote] = useState('');
  const addNote = useAddNote(id);
  const convert = useConvertLead(id);
  const can = useCan();

  if (isPending) return <LoadingState label="Loading lead…" />;
  if (isError) return <ErrorState error={error} onRetry={refetch} />;

  async function handleAddNote(event) {
    event.preventDefault();
    if (!note.trim()) return;
    await addNote.mutateAsync(note.trim());
    setNote('');
  }

  async function handleConvert() {
    const tenant = await convert.mutateAsync({});
    navigate(`/admin/customers?tenant=${tenant.data.id}`);
  }

  return (
    <div className="mx-auto max-w-5xl px-6 py-6">
      <Link
        to="/admin/leads"
        className="inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to the pipeline
      </Link>

      <header className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold text-ink">{lead.companyName}</h1>
            <Badge>{lead.stage}</Badge>
            {lead.convertedTenant ? (
              <Badge tone="success">Converted · {lead.convertedTenant.slug}</Badge>
            ) : null}
          </div>
          <p className="mt-1 text-sm text-ink-muted">
            {lead.contactName} · added {new Date(lead.createdAt).toLocaleDateString()}
          </p>
        </div>

        {/* Conversion is only offered once a contract is signed; the API
            enforces the same rule, so this hides an action rather than
            gating one. */}
        {lead.stage === 'SIGNED' && !lead.convertedTenant && can('leads:convert') ? (
          <Button onClick={handleConvert} disabled={convert.isPending}>
            {convert.isPending ? <Spinner className="size-4" /> : <UserCheck className="size-4" />}
            Convert to customer
          </Button>
        ) : null}
      </header>

      {convert.isError ? (
        <FormError>
          <span className="mt-4 block">{convert.error.message}</span>
        </FormError>
      ) : null}

      <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-5">
          <Card>
            <CardHeader title="Notes" description="What the team knows about this account." />
            <CardBody>
              <form onSubmit={handleAddNote} className="mb-5" hidden={!can('leads:update')}>
                <label htmlFor="note" className="sr-only">
                  Add a note
                </label>
                <textarea
                  id="note"
                  rows={3}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Add a note — what was said, what happens next…"
                  className="w-full rounded-lg border border-line-strong bg-surface-raised px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-brand-500/40"
                />
                <div className="mt-2 flex justify-end">
                  <Button type="submit" size="sm" disabled={!note.trim() || addNote.isPending}>
                    {addNote.isPending ? (
                      <Spinner className="size-4" />
                    ) : (
                      <MessageSquarePlus className="size-4" aria-hidden="true" />
                    )}
                    Add note
                  </Button>
                </div>
              </form>

              {lead.notes.length === 0 ? (
                <EmptyState
                  title="No notes yet"
                  description="The first call is usually worth writing down."
                />
              ) : (
                <ul className="space-y-4">
                  {lead.notes.map((entry) => (
                    <li key={entry.id} className="border-l-2 border-line pl-3.5">
                      <p className="whitespace-pre-wrap text-sm text-ink">{entry.body}</p>
                      <p className="mt-1 text-xs text-ink-subtle">
                        {entry.author ? `${entry.author.firstName} ${entry.author.lastName}` : 'Unknown'} ·{' '}
                        {new Date(entry.createdAt).toLocaleString()}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Activity" description="Everything that has happened, in order." />
            <CardBody>
              <ol className="space-y-3.5">
                {lead.activities.map((activity) => (
                  <li key={activity.id} className="flex gap-3">
                    <span aria-hidden="true" className="mt-1.5 size-1.5 shrink-0 rounded-full bg-brand-500" />
                    <div className="min-w-0">
                      <p className="text-sm text-ink">{describeActivity(activity)}</p>
                      <p className="text-xs text-ink-subtle">
                        {activity.actor
                          ? `${activity.actor.firstName} ${activity.actor.lastName}`
                          : formatActor(activity.actorType)}{' '}
                        · {new Date(activity.createdAt).toLocaleString()}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </CardBody>
          </Card>
        </div>

        <aside className="space-y-5">
          <Card>
            <CardHeader title="Contact" />
            <CardBody className="space-y-2.5 text-sm">
              <DetailRow icon={Mail} label="Email">
                <a href={`mailto:${lead.email}`} className="text-link hover:underline">
                  {lead.email}
                </a>
              </DetailRow>
              {lead.phone ? (
                <DetailRow icon={Phone} label="Phone">
                  {lead.phone}
                </DetailRow>
              ) : null}
              {lead.website ? (
                <DetailRow icon={Building2} label="Website">
                  <a
                    href={safeHref(lead.website, { allow: ['https:', 'http:'] })}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="break-all text-link hover:underline"
                  >
                    {lead.website}
                  </a>
                </DetailRow>
              ) : null}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Attribution" description="Where this lead came from." />
            <CardBody className="space-y-2 text-sm">
              <Meta label="Source" value={lead.source} />
              <Meta label="Campaign" value={lead.utmCampaign} />
              <Meta label="UTM source" value={lead.utmSource} />
              <Meta label="UTM medium" value={lead.utmMedium} />
              <Meta label="Referrer" value={lead.referrer} />
              <Meta label="Plan interest" value={lead.interestedPlan?.name} />
              <Meta
                label="Owner"
                value={lead.owner ? `${lead.owner.firstName} ${lead.owner.lastName}` : null}
              />
              {lead.lostReason ? <Meta label="Lost reason" value={lead.lostReason} /> : null}
            </CardBody>
          </Card>

          {lead.message ? (
            <Card>
              <CardHeader title="Their message" />
              <CardBody>
                <p className="whitespace-pre-wrap text-sm text-ink-muted">{lead.message}</p>
              </CardBody>
            </Card>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

function DetailRow({ icon: Icon, label, children }) {
  return (
    <div className="flex items-start gap-2.5">
      <Icon className="mt-0.5 size-4 shrink-0 text-ink-subtle" aria-hidden="true" />
      <div className="min-w-0">
        <span className="sr-only">{label}: </span>
        <span className="break-words text-ink">{children}</span>
      </div>
    </div>
  );
}

function Meta({ label, value }) {
  return (
    <div className="flex justify-between gap-4">
      <span className="shrink-0 text-ink-subtle">{label}</span>
      <span className="truncate text-right text-ink">{value || '—'}</span>
    </div>
  );
}

function describeActivity(activity) {
  switch (activity.type) {
    case 'lead.created':
      return 'Lead created';
    case 'lead.stage_changed':
      return `Moved from ${activity.fromStage} to ${activity.toStage}${
        activity.meta?.reason ? ` — ${activity.meta.reason}` : ''
      }`;
    case 'lead.note_added':
      return 'Note added';
    case 'lead.re_enquired':
      return 'Enquired again through the website';
    case 'lead.converted':
      return `Converted to customer account ${activity.meta?.slug ?? ''}`;
    case 'lead.updated':
      return `Updated ${activity.meta?.fields?.join(', ') ?? 'details'}`;
    default:
      return activity.type;
  }
}

function formatActor(actorType) {
  return { END_USER: 'From the website', SYSTEM: 'System', ADMIN_STAFF: 'Staff' }[actorType] ?? 'System';
}
