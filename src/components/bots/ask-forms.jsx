import { Plus, Star, Trash2 } from 'lucide-react';

import { Button } from '@/components/ui/Button.jsx';
import { Field } from '@/components/ui/Field.jsx';
import { Select } from '@/components/ui/Select.jsx';
import { uid } from './node-catalog.js';

/**
 * The forms for the Choice, Date and Rating questions (2026-11-18).
 *
 * `TextArea`, `VarInput` and `VariableName` come from NodeConfig, so these
 * share the editor's "Add Variable" menu and counters without a circular
 * import. The rules mirror the backend's `src/lib/bot-ask.js`.
 */

export const CHOICE_LIMIT = 10;

export function AskChoiceForm({ data, set, variables, TextArea, VarInput, VariableName }) {
  const options = data.options ?? [];
  const update = (id, patch) =>
    set({ options: options.map((option) => (option.id === id ? { ...option, ...patch } : option)) });
  const asList = options.length > 3 || options.some((option) => (option.label ?? '').length > 20);

  return (
    <>
      <TextArea
        label="What the bot says"
        required
        value={data.question}
        onChange={(question) => set({ question })}
        variables={variables}
        max={1024}
      />
      <VariableName
        value={data.variable}
        onChange={(variable) => set({ variable })}
        label="Save the answer in"
        hint="Saves the option's value (or its label if it has no value). Use it later as {{name}}."
      />

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-ink">
          Options ({options.length}/{CHOICE_LIMIT})
        </legend>
        <p className="text-xs text-ink-muted">Each option gets its own output.</p>
        {options.map((option, index) => (
          <div
            key={option.id}
            className="grid grid-cols-[1fr_1fr_auto] items-start gap-2 rounded-lg border border-line bg-surface-raised p-2"
          >
            <Field
              label={`Label ${index + 1}`}
              value={option.label ?? ''}
              maxLength={24}
              placeholder="e.g. Hotel"
              onChange={(event) => update(option.id, { label: event.target.value })}
            />
            <Field
              label="Value"
              value={option.value ?? ''}
              maxLength={100}
              placeholder="optional, e.g. hotel"
              onChange={(event) => update(option.id, { value: event.target.value })}
            />
            <button
              type="button"
              aria-label={`Remove option ${index + 1}`}
              disabled={options.length <= 2}
              onClick={() => set({ options: options.filter((entry) => entry.id !== option.id) })}
              className="mt-7 rounded-lg border border-danger/30 bg-surface-raised p-2 text-danger enabled:hover:bg-danger-soft disabled:opacity-40"
            >
              <Trash2 className="size-4" aria-hidden="true" />
            </button>
          </div>
        ))}
        <Button
          variant="secondary"
          size="sm"
          disabled={options.length >= CHOICE_LIMIT}
          onClick={() => set({ options: [...options, { id: uid(), label: '', value: '' }] })}
        >
          <Plus className="size-4" aria-hidden="true" /> Add option
        </Button>
      </fieldset>

      <p className="rounded-lg bg-surface-sunken px-3 py-2 text-xs text-ink-muted">
        {asList
          ? 'Sent as a list (more than three options, or a label longer than 20 characters).'
          : 'Sent as buttons. Add a fourth option and it becomes a list.'}{' '}
        The contact can also type the label, the value or the option&apos;s number.
      </p>
      {asList ? (
        <VarInput
          label="Button that opens the list"
          value={data.buttonText}
          placeholder="Choose"
          max={20}
          variables={variables}
          onChange={(buttonText) => set({ buttonText })}
        />
      ) : null}

      <label className="flex items-start justify-between gap-3 rounded-lg border border-line p-3 text-sm">
        <span>
          <span className="block font-medium text-ink">Allow another answer</span>
          <span className="text-xs text-ink-muted">
            Anything that matches no option goes down the “Other” output, saved as typed.
          </span>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={Boolean(data.allowOther)}
          onChange={(event) => set({ allowOther: event.target.checked })}
          className="mt-1 size-5 accent-brand-600"
        />
      </label>
    </>
  );
}

const ALLOW = [
  { value: 'any', label: 'Any date' },
  { value: 'future', label: 'Today or later' },
  { value: 'past', label: 'Today or earlier' },
];

export function AskDateForm({ data, set, variables, TextArea, VariableName }) {
  return (
    <>
      <TextArea
        label="What the bot says"
        required
        value={data.question}
        onChange={(question) => set({ question })}
        variables={variables}
        max={1024}
      />
      <VariableName
        value={data.variable}
        onChange={(variable) => set({ variable })}
        label="Save the date in"
        hint="Saved as YYYY-MM-DD, e.g. 2026-12-25 — easy to send to an API or compare in a condition."
      />
      <Select
        label="Allowed dates"
        value={data.allow ?? 'any'}
        options={ALLOW}
        onChange={(event) => set({ allow: event.target.value })}
      />
      <div className="grid grid-cols-2 gap-3">
        <Field
          label="Earliest date"
          type="date"
          value={data.minDate ?? ''}
          max={data.maxDate || undefined}
          onChange={(event) => set({ minDate: event.target.value || undefined })}
          hint="Optional"
        />
        <Field
          label="Latest date"
          type="date"
          value={data.maxDate ?? ''}
          min={data.minDate || undefined}
          onChange={(event) => set({ maxDate: event.target.value || undefined })}
          hint="Optional"
        />
      </div>
      <Field
        label="Dates to offer as a tap"
        type="number"
        min={0}
        max={9}
        value={data.suggestDays ?? 7}
        onChange={(event) => set({ suggestDays: Number(event.target.value) })}
        hint="Today, Tomorrow, Fri 20 Nov… as a list (0–9). The contact can always type any date, like 25/12/2026 or “tomorrow”."
      />
    </>
  );
}

export function AskRatingForm({ data, set, variables, TextArea, VariableName }) {
  const low = Number(data.lowThreshold ?? 0);
  return (
    <>
      <TextArea
        label="What the bot says"
        required
        value={data.question}
        onChange={(question) => set({ question })}
        variables={variables}
        max={1024}
      />
      <div className="flex items-center gap-1 text-warning" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((n) => (
          <Star key={n} className="size-5 fill-current" />
        ))}
        <span className="ml-2 text-xs text-ink-muted">The contact picks 1–5 stars, or types a number.</span>
      </div>
      <VariableName
        value={data.variable}
        onChange={(variable) => set({ variable })}
        label="Save the score in"
        hint="Saved as a number from 1 to 5."
      />
      <Select
        label="Send low scores down their own path"
        value={String(low)}
        options={[
          { value: '0', label: 'No — every score goes to “Rated”' },
          { value: '1', label: '1 star' },
          { value: '2', label: '2 stars or fewer' },
          { value: '3', label: '3 stars or fewer' },
          { value: '4', label: '4 stars or fewer' },
        ]}
        onChange={(event) => set({ lowThreshold: Number(event.target.value) })}
        hint={low > 0 ? 'Useful to hand an unhappy contact to a person.' : undefined}
      />
    </>
  );
}
