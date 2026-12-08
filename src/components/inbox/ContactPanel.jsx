import { useState } from 'react';
import { Mail, MessageCircle, NotebookPen, Pencil, UserCircle2, UserRound } from 'lucide-react';

import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Field, FormError } from '@/components/ui/Field.jsx';
import { Select } from '@/components/ui/Select.jsx';
import { useToast } from '@/components/ui/feedback.jsx';
import { formatDateTime } from '@/lib/format.js';
import { useAddNote, useAssignees, useNotes, useUpdateContact } from '@/lib/api/inbox.js';
import { useCan } from '@/lib/permissions.js';

import { formatPhone } from './inbox-format.js';

/**
 * The right-hand panel (Phase 39): who the contact is, and the team's notes
 * about them — never sent to the contact.
 */
export function ContactPanel({ conversation }) {
  const [tab, setTab] = useState('info');

  return (
    <aside aria-label="Contact" className="hidden w-72 shrink-0 flex-col border-l border-line bg-surface-raised xl:flex">
      <div role="tablist" aria-label="Contact panel" className="grid grid-cols-2 gap-1 border-b border-line p-2">
        {[
          ['info', 'User Info', UserRound],
          ['notes', 'Notes', NotebookPen],
        ].map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-sm ${
              tab === key ? 'bg-brand-50 font-medium text-link' : 'text-ink-muted hover:bg-surface-sunken'
            }`}
          >
            <Icon className="size-4" aria-hidden="true" />
            {label}
            {key === 'notes' && conversation.noteCount ? <span className="text-xs">({conversation.noteCount})</span> : null}
          </button>
        ))}
      </div>
      <div className="flex-1 overflow-y-auto p-3">
        {tab === 'info' ? <ContactInfo conversation={conversation} /> : <Notes conversation={conversation} />}
      </div>
    </aside>
  );
}

function ContactInfo({ conversation }) {
  const mayUpdate = useCan()('inbox:update');
  const [editing, setEditing] = useState(false);
  const contact = conversation.contact;

  if (editing) return <ContactForm conversation={conversation} onDone={() => setEditing(false)} />;

  return (
    <div className="space-y-3">
      <section className="rounded-lg border border-line">
        <header className="flex items-center justify-between border-b border-line px-3 py-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-ink">Contact</h3>
          <Button variant="secondary" size="sm" onClick={() => setEditing(true)} disabled={!mayUpdate}>
            <Pencil className="size-3.5" aria-hidden="true" />
            Edit
          </Button>
        </header>
        <dl className="divide-y divide-line text-sm">
          <Row label="Name">{contact.name || '-'}</Row>
          <Row label="Phone">
            {contact.phone ? (
              <span className="inline-flex items-center gap-1.5">
                <MessageCircle className="size-3.5 text-success" aria-hidden="true" />
                {formatPhone(contact.phone)}
              </span>
            ) : (
              '-'
            )}
          </Row>
          <Row label="Email">
            <span className="inline-flex items-center gap-1.5">
              <Mail className="size-3.5 text-ink-muted" aria-hidden="true" />
              {contact.email || '-'}
            </span>
          </Row>
          <Row label="Marketing Opt In">
            {contact.marketingOptIn === null || contact.marketingOptIn === undefined ? (
              '-'
            ) : (
              <Badge tone={contact.marketingOptIn ? 'success' : 'neutral'}>{contact.marketingOptIn ? 'Yes' : 'No'}</Badge>
            )}
          </Row>
          <Row label="Contact Owner">
            <span className="inline-flex items-center gap-1.5">
              <UserCircle2 className="size-3.5 text-ink-muted" aria-hidden="true" />
              {contact.owner?.name ?? '-'}
            </span>
          </Row>
          <Row label="Company">{contact.company || '-'}</Row>
        </dl>
      </section>

      <section className="rounded-lg border border-line">
        <h3 className="border-b border-line px-3 py-2 text-xs font-semibold uppercase tracking-wide text-ink">Additional details</h3>
        <dl className="divide-y divide-line text-sm">
          <Row label="Lead Status">{contact.leadStatus || '-'}</Row>
          {Object.entries(contact.fields ?? {}).map(([key, value]) => (
            <Row key={key} label={key}>
              {String(value) || '-'}
            </Row>
          ))}
        </dl>
      </section>

      <p className="text-xs text-ink-muted">First message {formatDateTime(conversation.startedAt)}</p>
    </div>
  );
}

function Row({ label, children }) {
  return (
    <div className="px-3 py-2">
      <dt className="text-xs text-ink-muted">{label}</dt>
      <dd className="mt-0.5 break-words text-ink">{children}</dd>
    </div>
  );
}

const LEAD_STATUSES = ['', 'New', 'Contacted', 'Interested', 'Hot', 'Booked', 'Lost'];

function ContactForm({ conversation, onDone }) {
  const toast = useToast();
  const update = useUpdateContact(conversation.id);
  const people = useAssignees();
  const contact = conversation.contact;
  const [form, setForm] = useState({
    name: contact.name ?? '',
    email: contact.email ?? '',
    company: contact.company ?? '',
    leadStatus: contact.leadStatus ?? '',
    marketingOptIn: contact.marketingOptIn === null || contact.marketingOptIn === undefined ? '' : String(contact.marketingOptIn),
    ownerId: contact.owner?.id ?? '',
  });
  const set = (patch) => setForm((current) => ({ ...current, ...patch }));

  const submit = (event) => {
    event.preventDefault();
    update.mutate(
      {
        name: form.name.trim(),
        email: form.email.trim(),
        company: form.company.trim(),
        leadStatus: form.leadStatus,
        marketingOptIn: form.marketingOptIn === '' ? null : form.marketingOptIn === 'true',
        ownerId: form.ownerId || null,
      },
      {
        onSuccess: () => {
          toast.success('Contact saved');
          onDone();
        },
      },
    );
  };

  const statuses = LEAD_STATUSES.includes(form.leadStatus) ? LEAD_STATUSES : [...LEAD_STATUSES, form.leadStatus];

  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="Name" value={form.name} maxLength={120} onChange={(event) => set({ name: event.target.value })} />
      <Field label="Email" type="email" value={form.email} onChange={(event) => set({ email: event.target.value })} />
      <Field label="Company" value={form.company} maxLength={120} onChange={(event) => set({ company: event.target.value })} />
      <Select
        label="Marketing Opt In"
        value={form.marketingOptIn}
        onChange={(event) => set({ marketingOptIn: event.target.value })}
        options={[
          { value: '', label: 'Not asked' },
          { value: 'true', label: 'Yes' },
          { value: 'false', label: 'No' },
        ]}
      />
      <Select
        label="Contact Owner"
        value={form.ownerId}
        onChange={(event) => set({ ownerId: event.target.value })}
        options={[{ value: '', label: 'Nobody' }, ...(people.data ?? []).map((person) => ({ value: person.id, label: person.name }))]}
      />
      <Select
        label="Lead Status"
        value={form.leadStatus}
        onChange={(event) => set({ leadStatus: event.target.value })}
        options={statuses.map((status) => ({ value: status, label: status || 'Not set' }))}
      />
      {update.isError ? <FormError>{update.error.message}</FormError> : null}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" size="sm" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" size="sm" disabled={update.isPending}>
          {update.isPending ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </form>
  );
}

function Notes({ conversation }) {
  const mayUpdate = useCan()('inbox:update');
  const notes = useNotes(conversation.id, { enabled: true });
  const add = useAddNote(conversation.id);
  const [text, setText] = useState('');

  return (
    <div className="space-y-3">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (text.trim()) add.mutate(text.trim(), { onSuccess: () => setText('') });
        }}
        className="space-y-2"
      >
        <label className="block">
          <span className="text-sm font-medium text-ink">Add a note</span>
          <textarea
            rows={3}
            value={text}
            maxLength={5000}
            onChange={(event) => setText(event.target.value)}
            placeholder="Only your team sees notes."
            className="mt-1.5 block w-full rounded-lg border border-line-strong bg-surface-raised px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-brand-500/40"
          />
        </label>
        {add.isError ? <FormError>{add.error.message}</FormError> : null}
        <div className="flex justify-end">
          <Button type="submit" size="sm" disabled={!text.trim() || add.isPending || !mayUpdate}>
            Save note
          </Button>
        </div>
      </form>

      {notes.isLoading ? <p className="text-sm text-ink-muted">Loading notes…</p> : null}
      <ul className="space-y-2">
        {(notes.data ?? []).map((note) => (
          <li key={note.id} className="rounded-lg border border-line bg-warning-soft/40 p-2.5 text-sm">
            <p className="whitespace-pre-wrap text-ink">{note.body}</p>
            <p className="mt-1 text-xs text-ink-muted">
              {note.source === 'bot' ? 'Bot' : (note.author?.name ?? 'A teammate')} · {formatDateTime(note.createdAt)}
            </p>
          </li>
        ))}
      </ul>
      {notes.data?.length === 0 ? <p className="text-sm text-ink-muted">No notes yet.</p> : null}
    </div>
  );
}
