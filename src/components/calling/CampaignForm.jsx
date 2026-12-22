import { useState } from 'react';

import { Button } from '@/components/ui/Button.jsx';
import { Field, FormError } from '@/components/ui/Field.jsx';
import { Select } from '@/components/ui/Select.jsx';
import { PURPOSES, fieldError, options } from '@/lib/calling.js';
import { TextArea } from './parts.jsx';

/** `datetime-local` wants the reader's own clock, without a zone. */
function toLocalInput(value) {
  if (!value) return '';
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

/** Name, purpose, brief and start time — for a new campaign or an existing one. */
export function CampaignForm({ campaign, mutation, submitLabel, onSaved, onCancel }) {
  const [draft, setDraft] = useState({
    name: campaign?.name ?? '',
    purpose: campaign?.purpose ?? 'LEAD',
    brief: campaign?.brief ?? '',
    startAt: toLocalInput(campaign?.startAt),
  });
  const bind = (key) => ({
    value: draft[key],
    onChange: (event) => setDraft({ ...draft, [key]: event.target.value }),
    error: fieldError(mutation.error, key),
  });

  async function submit(event) {
    event.preventDefault();
    const { startAt, ...rest } = draft;
    // Sent only when changed: a new time moves everybody still waiting.
    const moved = startAt !== toLocalInput(campaign?.startAt);
    try {
      const saved = await mutation.mutateAsync({
        ...rest,
        ...(moved ? { startAt: startAt ? new Date(startAt).toISOString() : null } : {}),
      });
      onSaved(saved);
    } catch {
      /* shown below */
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 pb-5">
      <Field label="Name" required maxLength={80} placeholder="December Goa leads" {...bind('name')} />
      <Select label="What the calls are for" options={options(PURPOSES)} {...bind('purpose')} />
      <TextArea
        label="Brief"
        rows={5}
        maxLength={4000}
        placeholder="Goa, 3 nights, ₹9,999 per person until 31 December. Ask for dates and how many people."
        hint="What the agent must know for this campaign."
        {...bind('brief')}
      />
      <Field label="Start calling from (blank: when you start it)" type="datetime-local" {...bind('startAt')} />
      <FormError>{mutation.error?.message}</FormError>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={mutation.isPending || !draft.name.trim()}>
          {mutation.isPending ? 'Saving…' : submitLabel}
        </Button>
      </div>
    </form>
  );
}
