import { useId, useState } from 'react';
import { X } from 'lucide-react';

import { Button } from '@/components/ui/Button.jsx';
import { Dialog } from '@/components/ui/Dialog.jsx';
import { Field, FormError } from '@/components/ui/Field.jsx';
import { Select } from '@/components/ui/Select.jsx';
import { BOT_TYPES, CHANNEL_LABELS, useBotOptions } from '@/lib/api/bots.js';

/**
 * Create Bot / Bot settings (Phase 38) — the side panel from the Bots list.
 *
 * The same form edits an existing bot's settings from the editor, so what
 * starts a bot is changed in the one place it was decided.
 *
 * @param {object} props
 * @param {object} [props.bot]       present when editing
 * @param {(values: object) => void} props.onSubmit
 * @param {() => void} props.onClose
 * @param {boolean} props.saving
 * @param {Error|null} props.error
 */
export function BotSettingsPanel({ bot, onSubmit, onClose, saving, error }) {
  const options = useBotOptions();
  const [form, setForm] = useState(() => ({
    name: bot?.name ?? '',
    channelType: bot?.channelType ?? '',
    triggerType: bot?.triggerType ?? '',
    triggers: bot?.triggers ?? [],
    matchMode: bot?.matchMode ?? 'exact',
    allChannels: bot?.allChannels ?? true,
    integrationIds: bot?.integrationIds ?? [],
    completionWaitMinutes: bot?.completionWaitMinutes ?? 1,
  }));
  const [draftTrigger, setDraftTrigger] = useState('');
  const [touched, setTouched] = useState(false);
  const set = (patch) => setForm((current) => ({ ...current, ...patch }));

  const channelLabel = CHANNEL_LABELS[form.channelType] ?? '';
  const channels = (options.data?.channels ?? []).filter((channel) => channel.channelType === form.channelType);

  const pendingTrigger = draftTrigger.trim();
  const triggers = pendingTrigger && !form.triggers.includes(pendingTrigger) ? [...form.triggers, pendingTrigger] : form.triggers;

  const errors = {
    name: form.name.trim() ? null : 'Enter the bot name.',
    channelType: form.channelType ? null : 'Choose where the bot runs.',
    triggerType: form.triggerType ? null : 'Choose the bot type.',
    triggers: form.triggerType === 'KEYWORD' && triggers.length === 0 ? 'Add at least one phrase.' : null,
    channels: !form.allChannels && form.integrationIds.length === 0 ? 'Choose at least one channel.' : null,
    wait:
      Number.isInteger(Number(form.completionWaitMinutes)) && form.completionWaitMinutes >= 1 && form.completionWaitMinutes <= 1440
        ? null
        : 'Between 1 and 1440 minutes.',
  };
  const valid = Object.values(errors).every((value) => !value);
  const show = (key) => (touched ? errors[key] : null);

  const addTrigger = () => {
    if (!pendingTrigger) return;
    if (!form.triggers.includes(pendingTrigger)) set({ triggers: [...form.triggers, pendingTrigger] });
    setDraftTrigger('');
  };

  const submit = (event) => {
    event?.preventDefault();
    setTouched(true);
    if (!valid) return;
    onSubmit({
      name: form.name.trim(),
      channelType: form.channelType,
      triggerType: form.triggerType,
      triggers: form.triggerType === 'KEYWORD' ? triggers : [],
      matchMode: form.matchMode,
      allChannels: form.allChannels,
      integrationIds: form.allChannels ? [] : form.integrationIds,
      completionWaitMinutes: Number(form.completionWaitMinutes),
    });
  };

  const formId = useId();
  let submitLabel = bot ? 'Save' : 'Submit';
  if (saving) submitLabel = 'Saving…';
  let noChannels = 'Choose a channel type first.';
  if (form.channelType) noChannels = `No ${channelLabel} channel is connected yet. Connect one under Integrations.`;

  return (
    <Dialog
      open
      side="right"
      size="md"
      onClose={onClose}
      dismissible={!saving}
      title={bot ? 'Bot settings' : 'Create Bot'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form={formId} disabled={saving}>
            {submitLabel}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} className="space-y-5" noValidate>
        <Field
          label={<Required>Bot Name</Required>}
          placeholder="Enter the bot name"
          value={form.name}
          maxLength={80}
          onChange={(event) => set({ name: event.target.value })}
          error={show('name')}
          data-autofocus
        />

        <Select
          label={<Required>Channel Type</Required>}
          value={form.channelType}
          onChange={(event) => set({ channelType: event.target.value, integrationIds: [] })}
          hint="Choose where this bot should be eligible to trigger."
          error={show('channelType')}
          options={[{ value: '', label: 'Select channel type' }, ...Object.entries(CHANNEL_LABELS).map(([value, label]) => ({ value, label }))]}
        />

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-ink">Channels</legend>
          <label className="flex items-center justify-between gap-3 rounded-lg border border-line-strong px-3 py-2.5 text-sm text-ink">
            <span>All {channelLabel || 'connected'} channels</span>
            <Toggle checked={form.allChannels} onChange={(allChannels) => set({ allChannels })} label={`All ${channelLabel} channels`} />
          </label>
          <p className="text-sm text-ink-muted">
            {form.allChannels ? 'Eligible on every channel of this type.' : 'Only on the channels you tick.'}
          </p>
          {!form.allChannels && channels.length === 0 ? (
            <p className="rounded-lg bg-surface-sunken px-3 py-2 text-sm text-ink-muted">{noChannels}</p>
          ) : null}
          {!form.allChannels && channels.length > 0 ? (
              <ul className="space-y-1.5">
                {channels.map((channel) => (
                  <li key={channel.id}>
                    <label className="flex items-center gap-2 text-sm text-ink">
                      <input
                        type="checkbox"
                        className="size-4 accent-brand-600"
                        checked={form.integrationIds.includes(channel.id)}
                        onChange={(event) =>
                          set({
                            integrationIds: event.target.checked
                              ? [...form.integrationIds, channel.id]
                              : form.integrationIds.filter((id) => id !== channel.id),
                          })
                        }
                      />
                      {channel.name}
                      {channel.status !== 'CONNECTED' ? <span className="text-xs text-ink-muted">({channel.status.toLowerCase()})</span> : null}
                    </label>
                  </li>
                ))}
              </ul>
          ) : null}
          {show('channels') ? (
            <p role="alert" className="text-sm text-danger">
              {show('channels')}
            </p>
          ) : null}
        </fieldset>

        <Select
          label={<Required>Bot Type</Required>}
          value={form.triggerType}
          onChange={(event) => set({ triggerType: event.target.value })}
          error={show('triggerType')}
          hint={BOT_TYPES.find((type) => type.value === form.triggerType)?.description}
          options={[{ value: '', label: 'Select the bot type' }, ...BOT_TYPES.map(({ value, label }) => ({ value, label }))]}
        />

        {form.triggerType === 'KEYWORD' ? (
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-ink">
              <Required>Trigger phrases</Required>
            </legend>
            {form.triggers.length > 0 ? (
              <ul className="flex flex-wrap gap-1.5">
                {form.triggers.map((trigger) => (
                  <li key={trigger} className="inline-flex max-w-full items-center gap-1 rounded-md bg-brand-50 px-2 py-1 text-xs text-link">
                    <span className="truncate">{trigger}</span>
                    <button
                      type="button"
                      aria-label={`Remove “${trigger}”`}
                      onClick={() => set({ triggers: form.triggers.filter((item) => item !== trigger) })}
                      className="rounded p-0.5 hover:bg-brand-100"
                    >
                      <X className="size-3" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            <div className="flex gap-2">
              <Field
                className="flex-1"
                label="Add a trigger phrase"
                placeholder="Hello! Can I get more info on this trip?"
                value={draftTrigger}
                maxLength={500}
                onChange={(event) => setDraftTrigger(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    addTrigger();
                  }
                }}
                error={show('triggers')}
              />
              <div className="pt-7">
                <Button variant="secondary" onClick={addTrigger} disabled={!pendingTrigger}>
                  Add
                </Button>
              </div>
            </div>
            <Select
              label="Match"
              value={form.matchMode}
              onChange={(event) => set({ matchMode: event.target.value })}
              options={[
                { value: 'exact', label: 'The whole message (recommended for click-to-chat links)' },
                { value: 'contains', label: 'Anywhere in the message' },
              ]}
              hint="Upper and lower case, extra spaces and a final ? or ! are ignored."
            />
          </fieldset>
        ) : null}

        <Field
          label={<Required>Time to wait before completion (minutes)</Required>}
          type="number"
          min={1}
          max={1440}
          value={form.completionWaitMinutes}
          onChange={(event) => set({ completionWaitMinutes: event.target.value === '' ? '' : Number(event.target.value) })}
          hint="How long the bot waits for an answer before the session ends."
          error={show('wait')}
        />

        {error ? <FormError>{error.message}</FormError> : null}
      </form>
    </Dialog>
  );
}

function Required({ children }) {
  return (
    <>
      {children} <span className="text-danger">*</span>
    </>
  );
}

function Toggle({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${checked ? 'bg-brand-500' : 'bg-line-strong'}`}
    >
      <span className={`inline-block size-4 rounded-full bg-surface-raised shadow transition-transform ${checked ? 'translate-x-4.5' : 'translate-x-0.5'}`} />
    </button>
  );
}
