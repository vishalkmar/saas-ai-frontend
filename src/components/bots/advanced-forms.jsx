import { useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Search, Trash2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/Button.jsx';
import { Field, FormError } from '@/components/ui/Field.jsx';
import { Select } from '@/components/ui/Select.jsx';
import { api } from '@/lib/api-client.js';

export const QUESTION_DEFAULTS = {
  attempts: 3,
  invalidAction: 'skip',
  retryMessage: 'Invalid response, please try again.',
  timeoutEnabled: true,
  timeoutMinutes: 3,
};
export const FORM_PRESETS = {
  lead: {
    name: 'Lead enquiry',
    fields: [
      { key: 'name', label: 'What is your full name?', type: 'text', required: true },
      { key: 'email', label: 'What is your email address?', type: 'email', required: true },
      { key: 'phone', label: 'What is your phone number?', type: 'phone', required: false },
    ],
  },
  booking: {
    name: 'Booking request',
    fields: [
      { key: 'name', label: 'What is your name?', type: 'text', required: true },
      { key: 'date', label: 'Which date would you like to book?', type: 'date', required: true },
      { key: 'guests', label: 'How many guests?', type: 'number', required: true, min: 1, max: 100 },
      { key: 'email', label: 'Where should we send the confirmation?', type: 'email', required: true },
    ],
  },
  support: {
    name: 'Support request',
    fields: [
      { key: 'email', label: 'What is your email address?', type: 'email', required: true },
      {
        key: 'category',
        label: 'What do you need help with?',
        type: 'select',
        required: true,
        options: ['Billing', 'Technical issue', 'Other'],
      },
      { key: 'details', label: 'Please describe the issue.', type: 'text', required: true },
    ],
  },
};
const fieldTypes = ['text', 'email', 'phone', 'number', 'date', 'select', 'media', 'location'].map(
  (value) => ({ value, label: value[0].toUpperCase() + value.slice(1) }),
);

export function ValidationSettings({ data, set, variables, TextArea, textRules = false }) {
  return (
    <details open className="space-y-4 rounded-xl border border-line bg-surface-sunken/40 p-4">
      <summary className="cursor-pointer text-sm font-semibold text-ink">Validation settings</summary>
      <Field
        label="Attempts"
        type="number"
        min={1}
        max={10}
        value={data.attempts ?? 3}
        onChange={(e) => set({ attempts: Number(e.target.value) })}
        hint="Invalid replies allowed before taking the selected action (1–10)."
      />
      <TextArea
        label="Validation error message"
        value={data.retryMessage ?? 'Invalid response, please try again.'}
        onChange={(retryMessage) => set({ retryMessage })}
        variables={variables}
        rows={2}
      />
      <fieldset className="space-y-3">
        <legend className="mb-2 text-sm font-medium">Action on invalid response</legend>
        {[
          ['drop', 'Drop from the bot', 'Send the error message and stop the flow.'],
          ['skip', 'Skip the question', 'Continue through the Next / Skipped outlet.'],
          ['fallback', 'Proceed to fallback', 'Continue through the Invalid / Fallback outlet.'],
        ].map(([value, label, hint]) => (
          <label key={value} className="flex cursor-pointer items-start gap-2 text-sm">
            <input
              type="radio"
              name="invalid-action"
              value={value}
              checked={(data.invalidAction ?? 'skip') === value}
              onChange={() => set({ invalidAction: value })}
              className="mt-1 accent-brand-600"
            />
            <span>
              <span className="block font-medium">{label}</span>
              <span className="text-xs text-ink-muted">{hint}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {textRules ? (
        <details className="space-y-3 border-t border-line pt-3">
          <summary className="cursor-pointer font-medium">Additional validation settings</summary>
          <div className="grid grid-cols-2 gap-3">
            {['minLength', 'maxLength', ...(data.validation === 'number' ? ['min', 'max'] : [])].map(
              (key) => (
                <Field
                  key={key}
                  label={
                    {
                      minLength: 'Minimum characters',
                      maxLength: 'Maximum characters',
                      min: 'Minimum value',
                      max: 'Maximum value',
                    }[key]
                  }
                  type="number"
                  value={data[key] ?? ''}
                  onChange={(e) => set({ [key]: e.target.value === '' ? undefined : Number(e.target.value) })}
                />
              ),
            )}
          </div>
        </details>
      ) : null}
      <label className="flex items-center justify-between border-t border-line pt-4 font-medium">
        Timeout enabled
        <input
          type="checkbox"
          role="switch"
          checked={data.timeoutEnabled ?? true}
          onChange={(e) => set({ timeoutEnabled: e.target.checked })}
          className="size-5 accent-brand-600"
        />
      </label>
      {(data.timeoutEnabled ?? true) ? (
        <Field
          label="Timeout (minutes)"
          type="number"
          min={1}
          max={1440}
          value={data.timeoutMinutes ?? 3}
          onChange={(e) => set({ timeoutMinutes: Number(e.target.value) })}
          hint="Takes the Timeout outlet. Without a connection the session expires. Checked every minute."
        />
      ) : null}
    </details>
  );
}

export function FormBuilder({ data, set, variables, TextArea, VarInput, VariableName }) {
  const fields = data.fields ?? [];
  const update = (index, patch) =>
    set({ fields: fields.map((field, i) => (i === index ? { ...field, ...patch } : field)) });
  const move = (index, delta) => {
    const next = [...fields];
    [next[index], next[index + delta]] = [next[index + delta], next[index]];
    set({ fields: next });
  };
  return (
    <>
      <p className="rounded-lg bg-brand-50 p-3 text-sm text-ink">
        A form inside the chat: the contact taps your button, answers each field, and the completed response
        is saved for later steps.
      </p>
      <Select
        label="Select form"
        value={data.preset ?? 'custom'}
        options={[
          { value: 'custom', label: 'Custom form' },
          ...Object.entries(FORM_PRESETS).map(([value, preset]) => ({ value, label: preset.name })),
        ]}
        onChange={(e) => {
          const preset = FORM_PRESETS[e.target.value];
          set({
            preset: e.target.value,
            ...(preset ? { formName: preset.name, fields: structuredClone(preset.fields) } : {}),
          });
        }}
      />
      <VarInput
        label="Header text"
        value={data.header}
        onChange={(header) => set({ header })}
        variables={variables}
        max={60}
      />
      <TextArea
        label="Question text"
        required
        value={data.body}
        onChange={(body) => set({ body })}
        variables={variables}
        max={1024}
      />
      <VarInput
        label="Footer text"
        value={data.footer}
        onChange={(footer) => set({ footer })}
        variables={variables}
        max={60}
      />
      <VarInput
        label="Button name"
        required
        value={data.buttonText}
        onChange={(buttonText) => set({ buttonText })}
        variables={variables}
        max={20}
      />
      <VariableName
        label="Store completed form in variable"
        value={data.variable}
        onChange={(variable) => set({ variable })}
        hint="Example: {{form_data.email}}. Answers are saved together after the final field."
      />
      <div className="space-y-3">
        <h3 className="font-semibold">
          Form fields <span className="text-ink-muted">{fields.length}/20</span>
        </h3>
        {fields.map((field, index) => (
          <section
            key={index}
            className="space-y-3 rounded-xl border border-line bg-surface-sunken/50 p-3"
            aria-label={`Field ${index + 1}`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase text-ink-muted">Field {index + 1}</span>
              <div className="flex gap-1">
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={index === 0}
                  aria-label={`Move field ${index + 1} up`}
                  onClick={() => move(index, -1)}
                >
                  <ArrowUp className="size-4" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={index === fields.length - 1}
                  aria-label={`Move field ${index + 1} down`}
                  onClick={() => move(index, 1)}
                >
                  <ArrowDown className="size-4" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Remove field ${index + 1}`}
                  onClick={() => set({ fields: fields.filter((_, i) => i !== index) })}
                >
                  <Trash2 className="size-4 text-danger" />
                </Button>
              </div>
            </div>
            <VarInput
              label="Field question"
              required
              value={field.label}
              max={200}
              variables={variables}
              onChange={(label) => update(index, { label })}
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field
                label="Field key"
                value={field.key}
                maxLength={40}
                onChange={(e) => update(index, { key: e.target.value })}
                placeholder="email"
              />
              <Select
                label="Field type"
                value={field.type}
                options={fieldTypes}
                onChange={(e) =>
                  update(index, {
                    type: e.target.value,
                    options: e.target.value === 'select' ? ['Option 1', 'Option 2'] : undefined,
                  })
                }
              />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={Boolean(field.required)}
                onChange={(e) => update(index, { required: e.target.checked })}
                className="accent-brand-600"
              />{' '}
              Required field
            </label>
            {field.type === 'select' ? (
              <TextArea
                label="Choices (one per line)"
                value={(field.options ?? []).join('\n')}
                max={250}
                rows={3}
                onChange={(value) => update(index, { options: value.split('\n') })}
                hint="Up to 10 unique choices, 24 characters each."
              />
            ) : null}
            {['text', 'number'].includes(field.type) ? (
              <div className="grid grid-cols-2 gap-3">
                {(field.type === 'number' ? ['min', 'max'] : ['minLength', 'maxLength']).map((key) => (
                  <Field
                    key={key}
                    label={
                      key === 'min'
                        ? 'Minimum value'
                        : key === 'max'
                          ? 'Maximum value'
                          : key === 'minLength'
                            ? 'Minimum characters'
                            : 'Maximum characters'
                    }
                    type="number"
                    value={field[key] ?? ''}
                    onChange={(e) =>
                      update(index, { [key]: e.target.value === '' ? undefined : Number(e.target.value) })
                    }
                  />
                ))}
              </div>
            ) : null}
          </section>
        ))}
        <Button
          variant="secondary"
          disabled={fields.length >= 20}
          onClick={() =>
            set({
              fields: [
                ...fields,
                { key: `field_${fields.length + 1}`, label: '', type: 'text', required: true },
              ],
            })
          }
        >
          <Plus className="size-4" /> Add field
        </Button>
      </div>
    </>
  );
}

const MEDIA = {
  image: { accept: 'image/jpeg,image/png', mb: 5, text: 'JPG, PNG' },
  video: { accept: 'video/mp4', mb: 16, text: 'MP4' },
  audio: {
    accept: 'audio/mpeg,audio/mp4,audio/aac,audio/ogg,audio/amr',
    mb: 16,
    text: 'MP3, M4A, AAC, OGG (Opus), AMR',
  },
  document: { accept: 'application/pdf', mb: 16, text: 'PDF' },
};

export function MediaSource({ data, set, variables, VarInput, onBusy }) {
  const [mode, setMode] = useState(data.mediaKey ? 'upload' : 'link');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const request = useRef(0);
  const spec = MEDIA[data.mediaType ?? 'image'];
  const upload = async (file) => {
    if (!file) return;
    if (!spec.accept.split(',').includes(file.type) || file.size > spec.mb * 1024 * 1024) {
      setError(`Choose ${spec.text}, up to ${spec.mb} MB.`);
      return;
    }
    const version = ++request.current;
    setBusy(true);
    onBusy?.(true);
    setError('');
    try {
      const result = await api.post('/bots/media', file, {
        binary: true,
        headers: { 'Content-Type': 'application/octet-stream' },
        query: { mime: file.type, filename: file.name.slice(0, 150) },
      });
      if (version === request.current) set({ ...result.data, url: '' });
    } catch (e) {
      setError(e.message);
    } finally {
      if (version === request.current) {
        setBusy(false);
        onBusy?.(false);
      }
    }
  };
  return (
    <div className="space-y-3">
      <div className="flex gap-2" aria-label="Media source">
        {['upload', 'link'].map((value) => (
          <Button
            key={value}
            size="sm"
            variant={mode === value ? 'primary' : 'secondary'}
            disabled={busy}
            onClick={() => {
              setMode(value);
              set({ mediaKey: undefined, mimeType: undefined, url: '' });
            }}
          >
            {value === 'upload' ? 'Upload' : 'Link'}
          </Button>
        ))}
      </div>
      {mode === 'link' ? (
        <VarInput
          label="Public URL"
          required
          value={data.url}
          onChange={(url) => set({ url, mediaKey: undefined })}
          variables={variables}
          max={2048}
          placeholder="https://example.com/file"
        />
      ) : (
        <label className="block space-y-2 rounded-xl border border-dashed border-line-strong bg-surface-sunken/50 p-5 text-center">
          <Upload className="mx-auto size-5 text-link" />
          <span className="block text-sm font-medium">
            {busy ? 'Uploading…' : data.mediaKey ? data.filename : 'Choose a media file'}
          </span>
          <span className="block text-xs text-ink-muted">
            {spec.text} · up to {spec.mb} MB
          </span>
          <input
            aria-label="Upload media file"
            type="file"
            accept={spec.accept}
            disabled={busy}
            className="block w-full text-xs"
            onChange={(e) => {
              void upload(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </label>
      )}
      {data.mediaKey ? (
        <p className="text-xs text-success" role="status">
          Uploaded and ready to send.
        </p>
      ) : null}
      {error ? <FormError>{error}</FormError> : null}
    </div>
  );
}

export function LocationSearch({ set }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const version = useRef(0);
  const search = async () => {
    const current = ++version.current;
    setBusy(true);
    setError('');
    try {
      const response = await api.get('/bots/locations', { query: { q: query } });
      if (version.current === current) setResults(response.data);
    } catch (e) {
      if (version.current === current) setError(e.message);
    } finally {
      if (version.current === current) setBusy(false);
    }
  };
  return (
    <div className="space-y-2 rounded-xl border border-line p-3">
      <div className="flex items-end gap-2">
        <Field
          className="flex-1"
          label="Search for a location"
          value={query}
          maxLength={200}
          placeholder="City, address or place"
          onChange={(e) => {
            version.current += 1;
            setBusy(false);
            setResults(null);
            setQuery(e.target.value);
          }}
        />
        <Button aria-label="Search locations" disabled={busy || query.trim().length < 3} onClick={search}>
          <Search className="size-4" />
          {busy ? 'Searching…' : 'Search'}
        </Button>
      </div>
      {error ? <FormError>{error} You can also enter coordinates below.</FormError> : null}
      {results?.length === 0 ? (
        <p role="status" className="text-sm text-ink-muted">
          No matching places. Try a more specific address.
        </p>
      ) : null}
      {results?.length ? (
        <ul className="max-h-52 divide-y divide-line overflow-y-auto">
          {results.map((place, i) => (
            <li key={i}>
              <button
                type="button"
                className="w-full rounded-md p-2 text-left text-sm hover:bg-brand-50"
                onClick={() => {
                  set(place);
                  setResults(null);
                  setQuery(place.address);
                }}
              >
                {place.address}
                <span className="block text-xs text-ink-muted">
                  {place.latitude}, {place.longitude}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <p className="text-xs text-ink-muted">
        Search by Photon ·{' '}
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noreferrer"
          className="text-link"
        >
          © OpenStreetMap contributors
        </a>
      </p>
    </div>
  );
}
