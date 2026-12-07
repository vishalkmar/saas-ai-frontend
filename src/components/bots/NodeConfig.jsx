import {
  FormBuilder,
  ValidationSettings,
  MediaSource,
  LocationSearch,
  QUESTION_DEFAULTS,
} from './advanced-forms.jsx';
import { AskChoiceForm, AskDateForm, AskRatingForm } from './ask-forms.jsx';
import { validateStep } from './step-validation.js';
import { MediaMessage } from './MediaMessage.jsx';
import { useId, useMemo, useRef, useState } from 'react';
import { Braces, Plus, Trash2 } from 'lucide-react';

import { Button } from '@/components/ui/Button.jsx';
import { Dialog } from '@/components/ui/Dialog.jsx';
import { Field, FormError } from '@/components/ui/Field.jsx';
import { Select } from '@/components/ui/Select.jsx';
import { useTestApi } from '@/lib/api/bots.js';

import { CONTACT_FIELD_OPTIONS, NODE_CATALOG, OPERATOR_LABELS, uid } from './node-catalog.js';

/**
 * The settings of one step (Phase 38).
 *
 * Edits are made on a copy and only reach the canvas on Save, so Cancel really
 * does cancel — the same contract as every other dialog in the dashboard.
 */
export function NodeConfig({ node, variables, assignees, agents = [], onSave, onClose }) {
  const spec = NODE_CATALOG[node.type];
  const [data, setData] = useState(() =>
    structuredClone({
      ...(node.type.startsWith('ask_') || node.type === 'send_form' ? QUESTION_DEFAULTS : {}),
      ...node.data,
      ...(node.type === 'send_media' ? { caption: node.data?.caption ?? node.data?.description ?? '' } : {}),
    }),
  );
  const set = (patch) => setData((current) => ({ ...current, ...patch }));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const Form = FORMS[node.type];
  const Icon = spec.icon;

  return (
    <Dialog
      open
      side="right"
      backdrop="transparent"
      scrollBody
      dismissible={!busy}
      onClose={onClose}
      size="md"
      title={
        <span className="flex items-center gap-2">
          <span className="grid size-7 place-items-center rounded-md bg-brand-50 text-brand-700">
            <Icon className="size-4" aria-hidden="true" />
          </span>
          {spec.label}
        </span>
      }
      description={spec.description}
      footer={
        <>
          <Button variant="secondary" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={busy}
            onClick={() => {
              const problem = validateStep(node.type, data);
              if (problem) {
                setError(problem);
                return;
              }
              onSave(
                node.type === 'assign_conversation'
                  ? withAssigneeName(data, data.assigneeType === 'bot' ? agents : assignees)
                  : data,
              );
            }}
          >
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-5 pb-1">
        {error ? <FormError>{error}</FormError> : null}
        <Field
          label="Step name"
          hint="Shown on the canvas. Optional."
          value={data.label ?? ''}
          maxLength={60}
          placeholder={spec.label}
          onChange={(event) => set({ label: event.target.value })}
        />
        {Form ? (
          <Form
            data={data}
            set={set}
            variables={variables}
            assignees={assignees}
            agents={agents}
            onBusy={setBusy}
            busy={busy}
          />
        ) : null}
        {node.type.startsWith('ask_') || node.type === 'send_form' ? (
          <ValidationSettings
            data={data}
            set={set}
            variables={variables}
            TextArea={TextArea}
            textRules={node.type === 'ask_text'}
          />
        ) : null}
      </div>
    </Dialog>
  );
}

function withAssigneeName(data, assignees) {
  const person = assignees.find((assignee) => assignee.id === data.assigneeId);
  return {
    ...data,
    assigneeName: data.assigneeType === 'team' ? data.teamName || 'Team' : (person?.name ?? ''),
  };
}

// =============================================================================
//  Shared inputs
// =============================================================================

/** A textarea with a label, a counter and an "Add Variable" menu. */
function TextArea({
  label,
  value,
  onChange,
  variables,
  max = 4096,
  rows = 4,
  hint,
  required = false,
  mono = false,
}) {
  const id = useId();
  const ref = useRef(null);

  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {label}
        {required ? <span className="text-danger"> *</span> : null}
      </label>
      <textarea
        id={id}
        ref={ref}
        rows={rows}
        maxLength={max}
        value={value ?? ''}
        onChange={(event) => onChange(event.target.value)}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className={`mt-1.5 block w-full rounded-lg border border-line-strong bg-surface-raised px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-brand-500/40 ${
          mono ? 'font-mono text-xs' : ''
        }`}
      />
      <div className="mt-1 flex items-center justify-between gap-2">
        {variables ? (
          <VariableMenu
            variables={variables}
            onPick={(name) => insertAt(ref.current, value, name, onChange)}
          />
        ) : (
          <span />
        )}
        <span className="text-xs text-ink-subtle">
          {(value ?? '').length}/{max}
        </span>
      </div>
      {hint ? (
        <p id={`${id}-hint`} className="mt-1 text-xs text-ink-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** An input with an "Add Variable" menu and a counter. */
function VarInput({
  label,
  value,
  onChange,
  variables,
  max = 1024,
  placeholder,
  required = false,
  hideLabel = false,
}) {
  const id = useId();
  const ref = useRef(null);

  return (
    <div>
      <label htmlFor={id} className={hideLabel ? 'sr-only' : 'block text-sm font-medium text-ink'}>
        {label}
        {required ? <span className="text-danger"> *</span> : null}
      </label>
      <input
        id={id}
        ref={ref}
        value={value ?? ''}
        maxLength={max}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className={`${hideLabel ? '' : 'mt-1.5'} block w-full rounded-lg border border-line-strong bg-surface-raised px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-brand-500/40`}
      />
      <div className="mt-1 flex items-center justify-between gap-2">
        {variables ? (
          <VariableMenu
            variables={variables}
            onPick={(name) => insertAt(ref.current, value, name, onChange)}
          />
        ) : (
          <span />
        )}
        <span className="text-xs text-ink-subtle">
          {(value ?? '').length}/{max}
        </span>
      </div>
    </div>
  );
}

function insertAt(element, value, name, onChange) {
  const text = value ?? '';
  const token = `{{${name}}}`;
  const start = element?.selectionStart ?? text.length;
  const end = element?.selectionEnd ?? text.length;
  onChange(text.slice(0, start) + token + text.slice(end));
  requestAnimationFrame(() => {
    element?.focus();
    element?.setSelectionRange(start + token.length, start + token.length);
  });
}

function VariableMenu({ variables, onPick }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="inline-flex items-center gap-1 rounded-md border border-brand-300 bg-brand-50 px-2 py-0.5 text-xs font-medium text-link hover:bg-brand-100"
      >
        <Braces className="size-3" aria-hidden="true" />
        Add Variable
      </button>
      {open ? (
        <ul className="absolute left-0 z-10 mt-1 max-h-56 w-56 overflow-y-auto rounded-lg border border-line bg-surface-raised py-1 shadow-lg">
          {variables.map((variable) => (
            <li key={variable.name}>
              <button
                type="button"
                className="block w-full px-3 py-1.5 text-left text-xs hover:bg-surface-sunken"
                onClick={() => {
                  onPick(variable.name);
                  setOpen(false);
                }}
              >
                <span className="font-mono text-ink">{`{{${variable.name}}}`}</span>
                <span className="block text-ink-muted">{variable.source}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function VariableName({ value, onChange, label = 'Save the answer in variable', hint }) {
  const invalid = value && !/^[a-zA-Z][a-zA-Z0-9_]{0,39}$/.test(value);
  return (
    <Field
      label={label}
      value={value ?? ''}
      placeholder="e.g. travel_month"
      onChange={(event) => onChange(event.target.value.replace(/\s+/g, '_'))}
      error={invalid ? 'Letters, numbers and underscores; not starting with a number.' : undefined}
      hint={hint ?? 'Use it later as {{name}} — in a message, a condition or an API call.'}
    />
  );
}

function RemoveButton({ label, onClick }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="rounded-lg border border-danger/30 bg-surface-raised p-2 text-danger hover:bg-danger-soft"
    >
      <Trash2 className="size-4" aria-hidden="true" />
    </button>
  );
}

// =============================================================================
//  One form per step
// =============================================================================

function SendTextForm({ data, set, variables }) {
  return (
    <TextArea
      label="Message"
      required
      value={data.text}
      onChange={(text) => set({ text })}
      variables={variables}
      rows={6}
    />
  );
}

function SendMediaForm({ data, set, variables, onBusy, busy }) {
  const [preview, setPreview] = useState(false);
  return (
    <>
      <Select
        label="Media type"
        disabled={busy}
        value={data.mediaType ?? 'image'}
        onChange={(event) =>
          set({
            mediaType: event.target.value,
            mediaKey: undefined,
            mimeType: undefined,
            url: '',
            filename: '',
          })
        }
        options={[
          { value: 'image', label: 'Image (JPG, PNG)' },
          { value: 'video', label: 'Video (MP4)' },
          { value: 'document', label: 'Document (PDF)' },
          { value: 'audio', label: 'Audio' },
        ]}
      />
      <MediaSource
        key={data.mediaType}
        data={data}
        set={set}
        variables={variables}
        VarInput={VarInput}
        onBusy={onBusy}
      />
      {data.mediaType === 'document' ? (
        <Field
          label="File name"
          value={data.filename ?? ''}
          onChange={(event) => set({ filename: event.target.value })}
          placeholder="Oman-itinerary.pdf"
        />
      ) : null}
      <TextArea
        label="Caption"
        value={data.caption}
        onChange={(caption) => set({ caption, description: undefined })}
        variables={variables}
        max={1024}
        rows={3}
        hint={
          data.mediaType === 'audio'
            ? 'Sent as a separate text message after the audio.'
            : 'Shown below the attachment and on the canvas card.'
        }
      />
      {data.mediaKey || data.url ? (
        <details
          className="space-y-3 rounded-xl border border-line p-3"
          onToggle={(event) => setPreview(event.currentTarget.open)}
        >
          <summary className="cursor-pointer font-medium">Attachment preview</summary>
          {preview ? <MediaMessage message={{ ...data, type: 'media' }} /> : null}
        </details>
      ) : null}
    </>
  );
}

function SendTemplateForm({ data, set, variables }) {
  const values = data.variables ?? [];
  return (
    <>
      <Field
        label="Approved template name"
        value={data.template ?? ''}
        onChange={(event) => set({ template: event.target.value.trim() })}
        hint="Exactly as it appears in WhatsApp Manager."
      />
      <Field
        label="Language code"
        value={data.language ?? 'en'}
        onChange={(event) => set({ language: event.target.value.trim() })}
        hint="For example en, en_US or hi."
      />
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-ink">Body variables</legend>
        {values.map((value, index) => (
          <div key={index} className="flex items-start gap-2">
            <div className="flex-1">
              <VarInput
                label={`{{${index + 1}}}`}
                value={value}
                variables={variables}
                onChange={(next) => set({ variables: values.map((v, i) => (i === index ? next : v)) })}
              />
            </div>
            <div className="pt-7">
              <RemoveButton
                label={`Remove variable ${index + 1}`}
                onClick={() => set({ variables: values.filter((_, i) => i !== index) })}
              />
            </div>
          </div>
        ))}
        <Button variant="secondary" size="sm" onClick={() => set({ variables: [...values, ''] })}>
          <Plus className="size-4" aria-hidden="true" /> Add body variable
        </Button>
      </fieldset>
    </>
  );
}

function SendCtaForm({ data, set, variables }) {
  return (
    <>
      <HeaderFields data={data} set={set} variables={variables} />
      <TextArea
        label="Message"
        required
        value={data.body}
        onChange={(body) => set({ body })}
        variables={variables}
        max={1024}
      />
      <VarInput
        label="Footer"
        value={data.footer}
        onChange={(footer) => set({ footer })}
        variables={variables}
        max={60}
      />
      <VarInput
        label="Button text"
        required
        value={data.buttonText}
        max={20}
        variables={variables}
        onChange={(buttonText) => set({ buttonText })}
      />
      <VarInput
        label="Link"
        required
        value={data.url}
        onChange={(url) => set({ url })}
        variables={variables}
        max={2048}
        placeholder="https://…"
      />
    </>
  );
}

function SendLocationForm({ data, set, variables }) {
  return (
    <>
      <LocationSearch set={set} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Latitude"
          required
          inputMode="decimal"
          value={data.latitude ?? ''}
          onChange={(event) => set({ latitude: event.target.value })}
          placeholder="23.5880"
        />
        <Field
          label="Longitude"
          required
          inputMode="decimal"
          value={data.longitude ?? ''}
          onChange={(event) => set({ longitude: event.target.value })}
          placeholder="58.3829"
        />
      </div>
      <VarInput
        label="Place name"
        value={data.name}
        variables={variables}
        onChange={(name) => set({ name })}
      />
      <VarInput
        label="Address"
        value={data.address}
        variables={variables}
        onChange={(address) => set({ address })}
      />
    </>
  );
}

function AskTextForm({ data, set, variables }) {
  return (
    <>
      <TextArea
        label="Question"
        required
        value={data.question}
        onChange={(question) => set({ question })}
        variables={variables}
      />
      <Select
        label="Expect"
        value={data.validation ?? 'none'}
        onChange={(event) => set({ validation: event.target.value })}
        options={[
          { value: 'none', label: 'Any text' },
          { value: 'email', label: 'An email address' },
          { value: 'number', label: 'A number' },
          { value: 'phone', label: 'A phone number' },
          { value: 'date', label: 'A date (YYYY-MM-DD)' },
        ]}
        hint="An answer that does not fit takes the Invalid answer path — or, if that is not connected, the question is asked again."
      />
      <VariableName value={data.variable} onChange={(variable) => set({ variable })} />
    </>
  );
}

function AskSimpleForm({ data, set, variables }) {
  return (
    <>
      <TextArea
        label="Question"
        required
        value={data.question}
        onChange={(question) => set({ question })}
        variables={variables}
      />
      <VariableName value={data.variable} onChange={(variable) => set({ variable })} />
    </>
  );
}

function AskButtonForm({ data, set, variables }) {
  const buttons = data.buttons ?? [];
  const update = (index, patch) =>
    set({ buttons: buttons.map((button, i) => (i === index ? { ...button, ...patch } : button)) });

  return (
    <>
      <HeaderFields media data={data} set={set} variables={variables} />
      <TextArea
        label="Question"
        required
        value={data.body}
        onChange={(body) => set({ body })}
        variables={variables}
        max={1024}
      />
      <VarInput
        label="Footer"
        value={data.footer}
        onChange={(footer) => set({ footer })}
        variables={variables}
        max={60}
      />
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-ink">Buttons (up to 3)</legend>
        {buttons.map((button, index) => (
          <div key={button.id} className="flex items-start gap-2">
            <VarInput
              label={`Button ${index + 1}`}
              value={button.title}
              max={20}
              variables={variables}
              onChange={(title) => update(index, { title })}
            />
            <div className="pt-7">
              <RemoveButton
                label={`Remove button ${index + 1}`}
                onClick={() => set({ buttons: buttons.filter((_, i) => i !== index) })}
              />
            </div>
          </div>
        ))}
        {buttons.length < 3 ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => set({ buttons: [...buttons, { id: uid(), title: '' }] })}
          >
            <Plus className="size-4" aria-hidden="true" /> Add button
          </Button>
        ) : null}
      </fieldset>
      <VariableName
        value={data.variable}
        onChange={(variable) => set({ variable })}
        hint="Saves the label of the button that was tapped."
      />
    </>
  );
}

function AskListForm({ data, set, variables }) {
  const items = data.items ?? [];
  const sections = [...new Set(items.map((item) => item.section ?? data.sectionTitle ?? 'Options'))];
  const update = (id, patch) =>
    set({ items: items.map((item) => (item.id === id ? { ...item, ...patch } : item)) });
  return (
    <>
      <HeaderFields data={data} set={set} variables={variables} />
      <TextArea
        label="Question"
        required
        value={data.body}
        onChange={(body) => set({ body })}
        variables={variables}
        max={1024}
      />
      <VarInput
        label="Footer"
        value={data.footer}
        onChange={(footer) => set({ footer })}
        variables={variables}
        max={60}
      />
      <VarInput
        label="Button that opens the list"
        required
        value={data.buttonText}
        max={20}
        variables={variables}
        onChange={(buttonText) => set({ buttonText })}
      />
      <h3 className="font-semibold">Options ({items.length}/10)</h3>
      {sections.map((section, index) => (
        <section key={index} className="space-y-3 rounded-xl border border-line bg-surface-sunken p-3">
          <Field
            label="Section name"
            value={section}
            maxLength={24}
            onChange={(e) =>
              set({
                sectionTitle: undefined,
                items: items.map((item) =>
                  (item.section ?? data.sectionTitle ?? 'Options') === section
                    ? { ...item, section: e.target.value }
                    : { ...item, section: item.section ?? data.sectionTitle ?? 'Options' },
                ),
              })
            }
          />
          {items
            .filter((item) => (item.section ?? data.sectionTitle ?? 'Options') === section)
            .map((item) => (
              <div key={item.id} className="space-y-2 rounded-lg border border-line bg-surface-raised p-3">
                <VarInput
                  label="Option title"
                  value={item.title}
                  max={24}
                  variables={variables}
                  onChange={(title) => update(item.id, { title })}
                />
                <VarInput
                  label="Option description"
                  value={item.description}
                  max={72}
                  variables={variables}
                  onChange={(description) => update(item.id, { description })}
                />
                <RemoveButton
                  label="Delete option"
                  onClick={() => set({ items: items.filter((entry) => entry.id !== item.id) })}
                />
              </div>
            ))}
          <div className="flex justify-between gap-2">
            <Button
              size="sm"
              variant="secondary"
              disabled={items.length >= 10}
              onClick={() => set({ items: [...items, { id: uid(), title: '', description: '', section }] })}
            >
              <Plus className="size-4" /> Add option
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                set({
                  items: items.filter((item) => (item.section ?? data.sectionTitle ?? 'Options') !== section),
                })
              }
            >
              Delete section
            </Button>
          </div>
        </section>
      ))}
      <Button
        variant="secondary"
        disabled={items.length >= 10}
        onClick={() => {
          let name = `Section ${  sections.length + 1}`;
          while (sections.includes(name)) name += ' new';
          set({ items: [...items, { id: uid(), title: '', description: '', section: name }] });
        }}
      >
        <Plus className="size-4" /> Add section
      </Button>
      <VariableName
        value={data.variable}
        onChange={(variable) => set({ variable })}
        hint="Saves the title of the option chosen."
      />
    </>
  );
}

function ConditionForm({ data, set, variables }) {
  const rules = data.rules ?? [];
  const update = (index, patch) =>
    set({ rules: rules.map((rule, i) => (i === index ? { ...rule, ...patch } : rule)) });
  const listId = useId();

  return (
    <>
      <Select
        label="Take the True path when"
        value={data.match ?? 'all'}
        onChange={(event) => set({ match: event.target.value })}
        options={[
          { value: 'all', label: 'AND ? all rules match' },
          { value: 'any', label: 'OR ? any rule matches' },
        ]}
      />
      <datalist id={listId}>
        {variables.map((variable) => (
          <option key={variable.name} value={variable.name} />
        ))}
      </datalist>
      <fieldset className="space-y-3">
        <legend className="text-sm font-medium text-ink">Rules</legend>
        {rules.map((rule, index) => (
          <div
            key={index}
            className="grid items-start gap-2 rounded-lg border border-line p-3 sm:grid-cols-[1fr_9rem_1fr_auto]"
          >
            <Field
              label="Variable"
              list={listId}
              value={rule.variable}
              placeholder="travel_month"
              onChange={(event) => update(index, { variable: event.target.value.replace(/[{}\s]/g, '') })}
            />
            <Select
              label="Is"
              value={rule.operator}
              onChange={(event) => update(index, { operator: event.target.value })}
              options={Object.entries(OPERATOR_LABELS).map(([value, label]) => ({ value, label }))}
            />
            {['is_set', 'is_not_set'].includes(rule.operator) ? (
              <div />
            ) : (
              <VarInput
                label="Value"
                value={rule.value}
                variables={variables}
                onChange={(value) => update(index, { value })}
              />
            )}
            <div className="pt-7">
              <RemoveButton
                label={`Remove rule ${index + 1}`}
                onClick={() => set({ rules: rules.filter((_, i) => i !== index) })}
              />
            </div>
          </div>
        ))}
        <Button
          variant="secondary"
          size="sm"
          onClick={() => set({ rules: [...rules, { variable: '', operator: 'equals', value: '' }] })}
        >
          <Plus className="size-4" aria-hidden="true" /> Add rule
        </Button>
      </fieldset>
      <p className="text-xs text-ink-muted">Text comparisons ignore upper and lower case.</p>
    </>
  );
}

function DelayForm({ data, set }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field
        label="Wait for"
        type="number"
        min={1}
        value={data.amount ?? ''}
        onChange={(event) => set({ amount: Number(event.target.value) })}
      />
      <Select
        label="Unit"
        value={data.unit ?? 'seconds'}
        onChange={(event) => set({ unit: event.target.value })}
        options={[
          { value: 'seconds', label: 'Seconds' },
          { value: 'minutes', label: 'Minutes' },
          { value: 'hours', label: 'Hours' },
        ]}
        hint="Up to 24 hours."
      />
    </div>
  );
}

function AssignForm({ data, set, assignees, agents }) {
  const type = data.assigneeType ?? 'user';
  const people = type === 'bot' ? agents : assignees;
  return (
    <>
      <Select
        label="Assignee type"
        value={type}
        options={[
          { value: 'user', label: 'User' },
          { value: 'bot', label: 'Bot (AI agent)' },
          { value: 'team', label: 'Team' },
        ]}
        onChange={(e) => set({ assigneeType: e.target.value, assigneeId: '', memberIds: [] })}
      />
      {type === 'team' ? (
        <>
          <Field
            label="Team name"
            value={data.teamName ?? ''}
            maxLength={60}
            onChange={(e) => set({ teamName: e.target.value })}
          />
          <fieldset className="space-y-2">
            <legend className="mb-2 font-medium">Team members</legend>
            {assignees.map((person) => (
              <label key={person.id} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={(data.memberIds ?? []).includes(person.id)}
                  onChange={(e) =>
                    set({
                      memberIds: e.target.checked
                        ? [...(data.memberIds ?? []), person.id]
                        : data.memberIds.filter((id) => id !== person.id),
                    })
                  }
                />
                {person.name}
              </label>
            ))}
          </fieldset>
          <p className="text-xs text-ink-muted">
            Routes to the selected active member with the fewest open conversations.
          </p>
        </>
      ) : (
        <Select
          label="Assign to"
          value={data.assigneeId ?? ''}
          onChange={(e) => set({ assigneeId: e.target.value })}
          options={[
            { value: '', label: type === 'bot' ? 'Choose an AI bot…' : 'Choose a teammate…' },
            ...people.map((person) => ({ value: person.id, label: person.name })),
          ]}
        />
      )}
      {type !== 'bot' ? (
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={data.pauseBot ?? true}
            onChange={(e) => set({ pauseBot: e.target.checked })}
          />{' '}
          Pause automation for human replies
        </label>
      ) : (
        <p className="text-xs text-ink-muted">
          The selected AI agent handles future messages after this flow ends.
        </p>
      )}
    </>
  );
}

function UpdateContactForm({ data, set, variables }) {
  const fields = data.fields ?? [];
  const update = (index, patch) =>
    set({ fields: fields.map((field, i) => (i === index ? { ...field, ...patch } : field)) });
  const listId = useId();

  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-medium text-ink">Fields to update</legend>
      <datalist id={listId}>
        {CONTACT_FIELD_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </datalist>
      {fields.map((field, index) => (
        <div
          key={index}
          className="grid items-start gap-2 rounded-lg border border-line p-3 sm:grid-cols-[12rem_1fr_auto]"
        >
          <Field
            label="Field"
            list={listId}
            value={field.field}
            onChange={(event) => update(index, { field: event.target.value.trim() })}
            hint="Or a custom field name."
          />
          <VarInput
            label="Value"
            value={field.value}
            onChange={(value) => update(index, { value })}
            variables={variables}
            max={500}
          />
          <div className="pt-7">
            <RemoveButton
              label={`Remove field ${index + 1}`}
              onClick={() => set({ fields: fields.filter((_, i) => i !== index) })}
            />
          </div>
        </div>
      ))}
      <Button
        variant="secondary"
        size="sm"
        onClick={() => set({ fields: [...fields, { field: '', value: '' }] })}
      >
        <Plus className="size-4" aria-hidden="true" /> Add field
      </Button>
    </fieldset>
  );
}

function AddNoteForm({ data, set, variables }) {
  return (
    <TextArea
      label="Note"
      required
      value={data.note}
      onChange={(note) => set({ note })}
      variables={variables}
      max={5000}
      hint="Visible to your team in the inbox. Never sent to the contact."
    />
  );
}

function InfoForm({ text }) {
  return <p className="rounded-lg bg-surface-sunken px-3 py-2 text-sm text-ink-muted">{text}</p>;
}

// --- API call -----------------------------------------------------------------

function PairList({ label, addLabel, pairs, onChange, variables, keyMax = 512, valueMax = 2048 }) {
  const update = (index, patch) =>
    onChange(pairs.map((pair, i) => (i === index ? { ...pair, ...patch } : pair)));

  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium text-ink">{label}</legend>
      {pairs.map((pair, index) => (
        <div key={index} className="space-y-1 rounded-lg bg-surface-sunken p-3">
          <VarInput
            label={`${label} ${index + 1} name`}
            hideLabel
            value={pair.key}
            placeholder="Name"
            max={keyMax}
            onChange={(key) => update(index, { key })}
          />
          <VarInput
            label={`${label} ${index + 1} value`}
            hideLabel
            value={pair.value}
            placeholder="Value"
            max={valueMax}
            onChange={(value) => update(index, { value })}
            variables={variables}
          />
          <div className="flex justify-end">
            <RemoveButton
              label={`Remove ${label.toLowerCase()} ${index + 1}`}
              onClick={() => onChange(pairs.filter((_, i) => i !== index))}
            />
          </div>
        </div>
      ))}
      <Button variant="secondary" size="sm" onClick={() => onChange([...pairs, { key: '', value: '' }])}>
        {addLabel}
      </Button>
    </fieldset>
  );
}

/** Every path in a JSON value, for the "store response" suggestions. */
function pathsOf(value, prefix = '', out = [], depth = 0) {
  if (depth > 5 || out.length > 200) return out;
  if (Array.isArray(value)) {
    if (value.length > 0) pathsOf(value[0], `${prefix}[0]`, out, depth + 1);
  } else if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      const path = prefix ? `${prefix}.${key}` : key;
      out.push(path);
      pathsOf(child, path, out, depth + 1);
    }
  }
  return out;
}

/** Variables the API URL/headers/body use, so Test API can ask for sample values. */
function referencedVariables(data) {
  const text = [
    data.url,
    data.body,
    ...(data.headers ?? []).map((h) => h.value),
    ...(data.params ?? []).map((p) => p.value),
  ].join(' ');
  return [...new Set([...text.matchAll(/\{\{\s*([a-zA-Z_][\w.]*)\s*\}\}/g)].map((match) => match[1]))];
}

function ApiCallForm({ data, set, variables }) {
  const test = useTestApi();
  const [samples, setSamples] = useState({});
  const listId = useId();
  const needed = referencedVariables(data);
  const mappings = data.responseMappings ?? [];

  const suggestions = useMemo(() => {
    try {
      return ['status', ...pathsOf(JSON.parse(data.sampleResponse || 'null'))];
    } catch {
      return ['status'];
    }
  }, [data.sampleResponse]);

  const run = () => {
    test.mutate(
      {
        method: data.method,
        url: data.url ?? '',
        headers: (data.headers ?? []).filter((h) => h.key),
        params: (data.params ?? []).filter((p) => p.key),
        body: data.body ?? '',
        variables: nestSamples(samples),
      },
      {
        onSuccess: (result) => {
          const body = typeof result.body === 'string' ? result.body : JSON.stringify(result.body, null, 2);
          set({ sampleResponse: body ?? '' });
        },
      },
    );
  };

  const updateMapping = (index, patch) =>
    set({
      responseMappings: mappings.map((mapping, i) => (i === index ? { ...mapping, ...patch } : mapping)),
    });

  return (
    <>
      <Select
        label="HTTP Method"
        value={data.method ?? 'GET'}
        onChange={(event) => set({ method: event.target.value })}
        options={['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((method) => ({
          value: method,
          label: method,
        }))}
      />
      <VarInput
        label="URL"
        required
        value={data.url}
        onChange={(url) => set({ url })}
        variables={variables}
        max={2048}
        placeholder="Enter the URL"
      />
      <PairList
        label="Headers"
        addLabel="Add Headers"
        pairs={data.headers ?? []}
        onChange={(headers) => set({ headers })}
        variables={variables}
      />
      <PairList
        label="Parameters"
        addLabel="Add Query Params"
        pairs={data.params ?? []}
        onChange={(params) => set({ params })}
        variables={variables}
      />
      {['GET', 'DELETE'].includes(data.method) ? null : (
        <TextArea
          label="Body"
          mono
          value={data.body}
          onChange={(body) => set({ body })}
          variables={variables}
          max={20000}
          rows={5}
          hint="Variables inside a JSON body are inserted safely as string content."
        />
      )}

      <section className="space-y-2 rounded-lg border border-line p-3" aria-label="Test your API request">
        <p className="text-sm font-medium text-ink">Test Your API Request</p>
        {needed.length > 0 ? (
          <div className="grid gap-2 sm:grid-cols-2">
            {needed.map((name) => (
              <Field
                key={name}
                label={`Sample {{${name}}}`}
                value={samples[name] ?? ''}
                onChange={(event) => setSamples((current) => ({ ...current, [name]: event.target.value }))}
              />
            ))}
          </div>
        ) : (
          <p className="text-xs text-ink-muted">
            Sends the request now, from our servers, and shows the answer below.
          </p>
        )}
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-ink-muted" aria-live="polite">
            {test.data
              ? `${test.data.status ?? 'No answer'} · ${test.data.durationMs} ms${test.data.error ? ` · ${test.data.error}` : ''}`
              : null}
          </p>
          <Button size="sm" onClick={run} disabled={!data.url || test.isPending}>
            {test.isPending ? 'Testing…' : 'Test API'}
          </Button>
        </div>
        {test.isError ? <FormError>{test.error.message}</FormError> : null}
      </section>

      <TextArea
        label="Sample Response"
        mono
        value={data.sampleResponse}
        onChange={(sampleResponse) => set({ sampleResponse })}
        max={20000}
        rows={5}
        hint="Filled by Test API, or paste one. Used to suggest paths below."
      />

      <fieldset className="space-y-2 rounded-lg border border-line p-3">
        <legend className="px-1 text-sm font-medium text-ink">Store response in variable</legend>
        <datalist id={listId}>
          {suggestions.map((path) => (
            <option key={path} value={path} />
          ))}
        </datalist>
        {mappings.map((mapping, index) => (
          <div key={index} className="grid items-start gap-2 sm:grid-cols-[1fr_1fr_auto]">
            <Field
              label="Response path"
              list={listId}
              value={mapping.path ?? ''}
              placeholder="data.price (blank = whole body)"
              onChange={(event) => updateMapping(index, { path: event.target.value.trim() })}
            />
            <VariableName
              label="Variable"
              hint=" "
              value={mapping.variable}
              onChange={(variable) => updateMapping(index, { variable })}
            />
            <div className="pt-7">
              <RemoveButton
                label={`Remove mapping ${index + 1}`}
                onClick={() => set({ responseMappings: mappings.filter((_, i) => i !== index) })}
              />
            </div>
          </div>
        ))}
        <Button
          variant="secondary"
          size="sm"
          className="w-full justify-center"
          onClick={() => set({ responseMappings: [...mappings, { path: '', variable: '' }] })}
        >
          Add Variable
        </Button>
      </fieldset>
    </>
  );
}

/** `{ "contact.name": "Ann" }` → `{ contact: { name: "Ann" } }`, as the runtime's scope is shaped. */
function nestSamples(samples) {
  const scope = {};
  for (const [path, value] of Object.entries(samples)) {
    const parts = path.split('.');
    let target = scope;
    parts.slice(0, -1).forEach((part) => {
      target[part] = typeof target[part] === 'object' && target[part] ? target[part] : {};
      target = target[part];
    });
    target[parts.at(-1)] = value;
  }
  return scope;
}

const FORMS = {
  send_form: (props) => (
    <FormBuilder {...props} TextArea={TextArea} VarInput={VarInput} VariableName={VariableName} />
  ),
  send_text: SendTextForm,
  send_media: SendMediaForm,
  send_template: SendTemplateForm,
  send_cta_url: SendCtaForm,
  send_location: SendLocationForm,
  ask_text: AskTextForm,
  ask_media: AskMediaForm,
  ask_location: AskSimpleForm,
  ask_button: AskButtonForm,
  ask_list: AskListForm,
  ask_choice: (props) => (
    <AskChoiceForm {...props} TextArea={TextArea} VarInput={VarInput} VariableName={VariableName} />
  ),
  ask_date: (props) => <AskDateForm {...props} TextArea={TextArea} VariableName={VariableName} />,
  ask_rating: (props) => <AskRatingForm {...props} TextArea={TextArea} VariableName={VariableName} />,
  condition: ConditionForm,
  delay: DelayForm,
  api_call: ApiCallForm,
  assign_conversation: AssignForm,
  unassign_conversation: () => (
    <InfoForm text="Returns the conversation to the unassigned queue in the inbox." />
  ),
  resolve_conversation: () => (
    <InfoForm text="Marks the conversation resolved. A new message from the contact reopens it." />
  ),
  update_contact: UpdateContactForm,
  add_note: AddNoteForm,
};

function HeaderFields({ data, set, variables, media = false }) {
  const type = data.headerType ?? (data.header ? 'text' : 'none');
  return (
    <>
      <Select
        label="Header type"
        value={type}
        options={['none', 'text', ...(media ? ['image', 'video', 'document'] : [])].map((value) => ({
          value,
          label: value[0].toUpperCase() + value.slice(1),
        }))}
        onChange={(e) => set({ headerType: e.target.value, header: '', headerUrl: '' })}
      />
      {type === 'text' ? (
        <VarInput
          label="Header"
          value={data.header}
          onChange={(header) => set({ header })}
          variables={variables}
          max={60}
        />
      ) : null}
      {['image', 'video', 'document'].includes(type) ? (
        <VarInput
          label="Header media URL"
          value={data.headerUrl}
          onChange={(headerUrl) => set({ headerUrl })}
          variables={variables}
          max={2048}
        />
      ) : null}
    </>
  );
}
function AskMediaForm(props) {
  const { data, set } = props;
  const types = data.mediaTypes ?? ['image', 'video', 'audio', 'document'];
  return (
    <>
      <AskSimpleForm {...props} />
      <fieldset className="space-y-2">
        <legend className="font-medium">Accepted media types</legend>
        <div className="flex flex-wrap gap-4">
          {['image', 'video', 'audio', 'document'].map((kind) => (
            <label key={kind} className="flex items-center gap-2 capitalize">
              <input
                type="checkbox"
                checked={types.includes(kind)}
                onChange={(e) =>
                  set({
                    mediaTypes: e.target.checked ? [...types, kind] : types.filter((type) => type !== kind),
                  })
                }
              />
              {kind}
            </label>
          ))}
        </div>
      </fieldset>
    </>
  );
}
