import {
  CalendarDays,
  CircleCheck,
  CirclePlay,
  Clock,
  Image,
  LayoutTemplate,
  Link2,
  List,
  ListChecks,
  MapPin,
  MapPinned,
  MessageSquareText,
  Play,
  Split,
  SquareMousePointer,
  Star,
  StickyNote,
  Type,
  UserCog,
  UserMinus,
  UserPlus,
  Webhook,
} from 'lucide-react';

/**
 * Every step the bot editor offers (Phase 38).
 *
 * The outlet names here are the backend's (`backend/src/lib/bot-flow.js`,
 * `NODE_TYPES`) — a connection drawn from "btn:book" is one the runtime follows
 * from the button with id "book". Change one side, change the other.
 */

/** A send step's outlets: delivered, or refused by the channel (Phase 38, owner request). */
const SEND_OUTLETS = [
  { id: 'next', label: 'On Success', tone: 'success' },
  { id: 'failure', label: 'On Failure', tone: 'danger' },
];

export const GROUPS = [
  { key: 'send', label: 'Send a message' },
  { key: 'ask', label: 'Ask a Question' },
  { key: 'logic', label: 'Logic & Flow Control' },
  { key: 'integration', label: 'Integrations' },
  { key: 'action', label: 'Actions' },
];

const uid = () => globalThis.crypto.randomUUID().slice(0, 12);

const firstLine = (text, max = 90) => {
  const value = String(text ?? '').trim();
  return value.length > max ? `${value.slice(0, max)}…` : value;
};

const OPERATOR_LABELS = {
  equals: 'is',
  not_equals: 'is not',
  contains: 'contains',
  not_contains: 'does not contain',
  starts_with: 'starts with',
  ends_with: 'ends with',
  greater_than: '>',
  less_than: '<',
  is_set: 'is set',
  is_not_set: 'is empty',
  matches: 'matches',
};

export { OPERATOR_LABELS };

/**
 * @type {Record<string, {
 *   label: string, group: string, icon: any, description: string,
 *   defaults?: () => object,
 *   summary?: (data: object) => string,
 *   outlets: (data: object) => { id: string, label: string, tone?: 'success'|'danger' }[],
 * }>}
 */
export const NODE_CATALOG = {
  start: {
    label: 'Start',
    group: 'start',
    icon: Play,
    description: 'Where every run begins.',
    outlets: () => [{ id: 'next', label: '' }],
  },

  send_text: {
    label: 'Send Text',
    group: 'send',
    icon: Type,
    description: 'A plain message. Use {{variables}} to personalise it.',
    defaults: () => ({ text: '' }),
    summary: (data) => firstLine(data.text) || 'No message yet',
    outlets: () => SEND_OUTLETS,
  },
  send_media: {
    label: 'Send Media',
    group: 'send',
    icon: CirclePlay,
    description: 'Upload an image, video, audio clip or PDF document, or use a public link.',
    defaults: () => ({ mediaType: 'image', url: '', caption: '' }),
    summary: (data) =>
      [
        data.mediaKey || data.url
          ? `${data.mediaType || 'Media'}: ${firstLine(data.filename || data.url || 'Uploaded attachment', 70)}`
          : 'No media yet',
        firstLine(data.caption ?? data.description, 140),
      ]
        .filter(Boolean)
        .join('\n'),
    outlets: () => SEND_OUTLETS,
  },
  send_template: {
    label: 'Send Template',
    group: 'send',
    icon: LayoutTemplate,
    description: 'A WhatsApp template Meta has approved — the only message allowed after 24 hours.',
    defaults: () => ({ template: '', language: 'en', variables: [] }),
    summary: (data) => (data.template ? `Template: ${data.template}` : 'No template chosen'),
    outlets: () => SEND_OUTLETS,
  },
  send_cta_url: {
    label: 'Send CTA URL',
    group: 'send',
    icon: Link2,
    description: 'A message with one button that opens a link.',
    defaults: () => ({ body: '', buttonText: '', url: '' }),
    summary: (data) => firstLine(data.body) || 'No message yet',
    outlets: () => SEND_OUTLETS,
  },
  send_form: {
    label: 'Send Form',
    group: 'send',
    icon: LayoutTemplate,
    description: 'Collect a complete form inside the chat, validate each field and save the answers.',
    defaults: () => ({
      body: '',
      buttonText: 'Fill form',
      variable: 'form_data',
      preset: 'custom',
      fields: [{ key: 'name', label: 'What is your name?', type: 'text', required: true }],
    }),
    summary: (data) => `${data.formName || 'Custom form'  } ? ${  data.fields?.length ?? 0  } fields`,
    outlets: () => [
      { id: 'next', label: 'Completed', tone: 'success' },
      { id: 'invalid', label: 'Invalid answer', tone: 'danger' },
    ],
  },
  send_location: {
    label: 'Send Location',
    group: 'send',
    icon: MapPin,
    description: 'A pin on a map — your office, a meeting point.',
    defaults: () => ({ latitude: '', longitude: '', name: '', address: '' }),
    summary: (data) =>
      data.name || (data.latitude ? `${data.latitude}, ${data.longitude}` : 'No location yet'),
    outlets: () => SEND_OUTLETS,
  },

  ask_text: {
    label: 'Ask Text',
    group: 'ask',
    icon: MessageSquareText,
    description: 'Ask a question and save the typed answer in a variable.',
    defaults: () => ({ question: '', variable: '', validation: 'none' }),
    summary: (data) => firstLine(data.question) || 'No question yet',
    outlets: () => [
      { id: 'next', label: 'Answered', tone: 'success' },
      { id: 'invalid', label: 'Invalid answer', tone: 'danger' },
    ],
  },
  ask_media: {
    label: 'Ask Media',
    group: 'ask',
    icon: Image,
    description: 'Ask for a photo, video or file.',
    defaults: () => ({ question: '', variable: '' }),
    summary: (data) => firstLine(data.question) || 'No question yet',
    outlets: () => [
      { id: 'next', label: 'Received', tone: 'success' },
      { id: 'invalid', label: 'Not media', tone: 'danger' },
    ],
  },
  ask_button: {
    label: 'Ask Button Option',
    group: 'ask',
    icon: SquareMousePointer,
    description: 'Up to three buttons. Each button gets its own path.',
    defaults: () => ({
      body: '',
      variable: '',
      buttons: [
        { id: uid(), title: 'Yes' },
        { id: uid(), title: 'No' },
      ],
    }),
    summary: (data) => firstLine(data.body) || 'No question yet',
    outlets: (data) => [
      ...(data.buttons ?? []).map((button) => ({ id: `btn:${button.id}`, label: button.title || 'Button' })),
      { id: 'fallback', label: 'Anything else', tone: 'danger' },
    ],
  },
  ask_list: {
    label: 'Ask List Option',
    group: 'ask',
    icon: List,
    description: 'Up to ten options in a list. Each option gets its own path.',
    defaults: () => ({
      body: '',
      buttonText: 'View options',
      variable: '',
      items: [{ id: uid(), title: 'Option 1', description: '' }],
    }),
    summary: (data) => firstLine(data.body) || 'No question yet',
    outlets: (data) => [
      ...(data.items ?? []).map((item) => ({ id: `item:${item.id}`, label: item.title || 'Option' })),
      { id: 'fallback', label: 'Anything else', tone: 'danger' },
    ],
  },
  ask_choice: {
    label: 'Ask Choice',
    group: 'ask',
    icon: ListChecks,
    description: 'Options with a label and a value. Each option gets its own output.',
    defaults: () => ({
      question: '',
      variable: '',
      allowOther: false,
      options: [
        { id: uid(), label: 'Option 1', value: '' },
        { id: uid(), label: 'Option 2', value: '' },
      ],
    }),
    summary: (data) => firstLine(data.question) || 'No question yet',
    outlets: (data) => [
      ...(data.options ?? []).map((option) => ({ id: `opt:${option.id}`, label: option.label || 'Option' })),
      ...(data.allowOther ? [{ id: 'other', label: 'Other', tone: 'danger' }] : []),
    ],
  },
  ask_date: {
    label: 'Ask Date',
    group: 'ask',
    icon: CalendarDays,
    description: 'Ask for a date: tap a suggested day or type one. Saved as YYYY-MM-DD.',
    defaults: () => ({ question: '', variable: '', allow: 'any', suggestDays: 7 }),
    summary: (data) => {
      const range = [data.minDate && `from ${data.minDate}`, data.maxDate && `to ${data.maxDate}`]
        .filter(Boolean)
        .join(' ');
      const allow = { future: 'today or later', past: 'today or earlier' }[data.allow];
      const rule = [allow, range].filter(Boolean).join(', ');
      return firstLine(data.question) ? `${firstLine(data.question, 70)}${rule ? ` (${rule})` : ''}` : 'No question yet';
    },
    outlets: () => [
      { id: 'next', label: 'Date given', tone: 'success' },
      { id: 'invalid', label: 'Not a date', tone: 'danger' },
    ],
  },
  ask_rating: {
    label: 'Ask Rating',
    group: 'ask',
    icon: Star,
    description: 'One to five stars. Low scores can take their own path.',
    defaults: () => ({ question: 'How would you rate us?', variable: 'rating', lowThreshold: 0 }),
    summary: (data) => firstLine(data.question) || 'No question yet',
    outlets: (data) => [
      { id: 'next', label: 'Rated', tone: 'success' },
      ...(Number(data.lowThreshold) > 0
        ? [{ id: 'low', label: `${data.lowThreshold} star${Number(data.lowThreshold) > 1 ? 's' : ''} or fewer`, tone: 'danger' }]
        : []),
      { id: 'invalid', label: 'No rating', tone: 'danger' },
    ],
  },
  ask_location: {
    label: 'Ask Location',
    group: 'ask',
    icon: MapPinned,
    description: 'Ask the contact to share where they are.',
    defaults: () => ({ question: '', variable: '' }),
    summary: (data) => firstLine(data.question) || 'No question yet',
    outlets: () => [
      { id: 'next', label: 'Shared', tone: 'success' },
      { id: 'invalid', label: 'Not a location', tone: 'danger' },
    ],
  },

  condition: {
    label: 'Condition',
    group: 'logic',
    icon: Split,
    description: 'Branch on a variable: the contact’s answer, an API result.',
    defaults: () => ({ match: 'all', rules: [{ variable: '', operator: 'equals', value: '' }] }),
    summary: (data) =>
      (data.rules ?? [])
        .filter((rule) => rule.variable)
        .map((rule) => `${rule.variable} ${OPERATOR_LABELS[rule.operator] ?? ''} ${rule.value ?? ''}`.trim())
        .join(data.match === 'any' ? ' or ' : ' and ') || 'No rules yet',
    outlets: () => [
      { id: 'true', label: 'True', tone: 'success' },
      { id: 'false', label: 'False', tone: 'danger' },
    ],
  },
  delay: {
    label: 'Delay',
    group: 'logic',
    icon: Clock,
    description: 'Wait before the next step. A message during the wait can take another path.',
    defaults: () => ({ amount: 5, unit: 'seconds' }),
    summary: (data) => `${data.amount ?? 0} ${data.unit ?? 'seconds'}`,
    outlets: () => [
      { id: 'complete', label: 'On Complete', tone: 'success' },
      { id: 'interrupt', label: 'On Interrupt', tone: 'danger' },
    ],
  },

  api_call: {
    label: 'API Call',
    group: 'integration',
    icon: Webhook,
    description: 'Call your own system and use the answer in the flow.',
    defaults: () => ({
      method: 'GET',
      url: '',
      headers: [{ key: 'content-type', value: 'application/json' }],
      params: [],
      body: '{}',
      responseMappings: [],
      sampleResponse: '',
    }),
    summary: (data) => (data.url ? `${data.method} ${firstLine(data.url, 60)}` : 'No URL yet'),
    outlets: () => [
      { id: 'success', label: 'On Success', tone: 'success' },
      { id: 'failure', label: 'On Failure', tone: 'danger' },
    ],
  },

  assign_conversation: {
    label: 'Assign Conversation',
    group: 'action',
    icon: UserPlus,
    description: 'Hand the conversation to a teammate in the inbox.',
    defaults: () => ({ assigneeId: '', assigneeType: 'user', pauseBot: true }),
    summary: (data) => (data.assigneeName ? `To ${data.assigneeName}` : 'Nobody chosen'),
    outlets: () => [{ id: 'next', label: '' }],
  },
  unassign_conversation: {
    label: 'Unassign Conversation',
    group: 'action',
    icon: UserMinus,
    description: 'Return the conversation to the unassigned queue.',
    summary: () => 'Clears the assignee',
    outlets: () => [{ id: 'next', label: '' }],
  },
  update_contact: {
    label: 'Update Contact Fields',
    group: 'action',
    icon: UserCog,
    description: 'Save what you learned on the contact’s profile.',
    defaults: () => ({ fields: [{ field: 'name', value: '' }] }),
    summary: (data) =>
      (data.fields ?? [])
        .map((field) => field.field)
        .filter(Boolean)
        .join(', ') || 'No fields yet',
    outlets: () => [{ id: 'next', label: '' }],
  },
  resolve_conversation: {
    label: 'Resolve Conversation',
    group: 'action',
    icon: CircleCheck,
    description: 'Mark the conversation resolved.',
    summary: () => 'Marks it resolved',
    outlets: () => [{ id: 'next', label: '' }],
  },
  add_note: {
    label: 'Add Note',
    group: 'action',
    icon: StickyNote,
    description: 'An internal note on the conversation. The contact never sees it.',
    defaults: () => ({ note: '' }),
    summary: (data) => firstLine(data.note) || 'No note yet',
    outlets: () => [{ id: 'next', label: '' }],
  },
};

/** Contact fields an Update Contact step can write (others are saved as custom fields). */
export const CONTACT_FIELD_OPTIONS = [
  { value: 'name', label: 'Name' },
  { value: 'email', label: 'Email' },
  { value: 'company', label: 'Company' },
  { value: 'leadStatus', label: 'Lead status' },
  { value: 'marketingOptIn', label: 'Marketing opt-in' },
];

export { uid };

// Every new question exposes the same retry/timeout contract as the runtime.
for (const [type, spec] of Object.entries(NODE_CATALOG)) {
  if (!type.startsWith('ask_') && type !== 'send_form') continue;
  const defaults = spec.defaults;
  spec.defaults = () => ({
    attempts: 3,
    invalidAction: 'skip',
    retryMessage: 'Invalid response, please try again.',
    timeoutEnabled: true,
    timeoutMinutes: 3,
    ...defaults(),
  });
  const outlets = spec.outlets;
  spec.outlets = (data) => [
    ...outlets(data),
    ...(['ask_button', 'ask_list', 'ask_choice'].includes(type) ? [{ id: 'next', label: 'Skipped' }] : []),
    { id: 'timeout', label: 'Timeout', tone: 'danger' },
  ];
}
