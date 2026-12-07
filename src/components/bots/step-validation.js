const name = (value) =>
  /^[a-zA-Z][a-zA-Z0-9_]{0,39}$/.test(value ?? '') &&
  !['constructor', 'prototype', 'contact', 'trigger', 'lastMessage', 'apiStatus'].includes(value);
const url = (value) => {
  try {
    const parsed = new URL(String(value).replace(/\{\{[^}]+\}\}/g, 'sample'));
    return ['https:', 'http:'].includes(parsed.protocol) && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
};

/** Immediate editor feedback. The server independently enforces publication rules. */
export function validateStep(type, data) {
  const required =
    {
      send_text: ['text'],
      send_media: data.mediaKey ? [] : ['url'],
      send_template: ['template'],
      send_cta_url: ['body', 'buttonText', 'url'],
      send_form: ['body', 'buttonText', 'variable'],
      ask_text: ['question'],
      ask_media: ['question'],
      ask_location: ['question'],
      ask_choice: ['question'],
      ask_date: ['question'],
      ask_rating: ['question'],
      ask_button: ['body'],
      ask_list: ['body', 'buttonText'],
      add_note: ['note'],
      api_call: ['url'],
    }[type] ?? [];
  if (required.some((key) => !String(data[key] ?? '').trim()))
    {return 'Complete the required fields before saving.';}
  if (data.variable && !name(data.variable))
    {return 'Variable names must start with a letter and contain only letters, numbers or underscores. Built-in names are reserved.';}
  if (['send_media', 'send_cta_url', 'api_call'].includes(type) && !data.mediaKey && !url(data.url))
    {return 'Enter a valid http or https URL.';}
  if (['image', 'video', 'document'].includes(data.headerType) && !url(data.headerUrl))
    {return 'Enter a valid header media URL.';}
  if (
    type === 'send_location' &&
    (data.latitude == null ||
      data.longitude == null ||
      String(data.latitude).trim() === '' ||
      String(data.longitude).trim() === '' ||
      !Number.isFinite(Number(data.latitude)) ||
      !Number.isFinite(Number(data.longitude)) ||
      Math.abs(Number(data.latitude)) > 90 ||
      Math.abs(Number(data.longitude)) > 180)
  )
    {return 'Enter valid latitude (-90 to 90) and longitude (-180 to 180).';}
  for (const [key, max] of Object.entries({
    text: 4096,
    question: type === 'ask_location' ? 1024 : 4096,
    body: 1024,
    header: 60,
    footer: 60,
    buttonText: 20,
    caption: 1024,
    retryMessage: 4096,
    note: 4096,
  }))
    {if (String(data[key] ?? '').length > max)
      {return `${key} allows at most ${max} characters, including variable tokens.`;}}
  if (
    data.attempts != null &&
    (!Number.isInteger(Number(data.attempts)) || data.attempts < 1 || data.attempts > 10)
  )
    {return 'Attempts must be between 1 and 10.';}
  if (
    data.timeoutEnabled &&
    (!Number.isFinite(Number(data.timeoutMinutes)) || data.timeoutMinutes < 1 || data.timeoutMinutes > 1440)
  )
    {return 'Timeout must be between 1 and 1440 minutes.';}
  for (const [min, max] of [
    ['minLength', 'maxLength'],
    ['min', 'max'],
  ])
    {if (data[min] != null && data[max] != null && Number(data[min]) > Number(data[max]))
      {return 'The minimum cannot exceed the maximum.';}}
  if (type === 'ask_media' && data.mediaTypes?.length === 0)
    {return 'Select at least one accepted media type.';}
  if (type === 'ask_button' || type === 'ask_list') {
    const entries = type === 'ask_button' ? data.buttons : data.items;
    const max = type === 'ask_button' ? 3 : 10;
    const titleMax = type === 'ask_button' ? 20 : 24;
    if (
      !entries?.length ||
      entries.length > max ||
      entries.some((entry) => !entry.title?.trim() || entry.title.length > titleMax)
    )
      {return `Add 1–${max} options with labels up to ${titleMax} characters.`;}
    if (new Set(entries.map((entry) => entry.title.trim().toLowerCase())).size !== entries.length)
      {return 'Option labels must be unique.';}
  }
  if (type === 'ask_choice') {
    const options = data.options ?? [];
    if (options.length < 2 || options.length > 10) return 'Add 2–10 options.';
    if (options.some((option) => !option.label?.trim() || option.label.length > 24))
      {return 'Every option needs a label of up to 24 characters.';}
    if (new Set(options.map((option) => option.label.trim().toLowerCase())).size !== options.length)
      {return 'Option labels must be unique.';}
  }
  if (type === 'ask_date') {
    const iso = /^\d{4}-\d{2}-\d{2}$/;
    if ((data.minDate && !iso.test(data.minDate)) || (data.maxDate && !iso.test(data.maxDate)))
      {return 'Enter the dates as YYYY-MM-DD.';}
    if (data.minDate && data.maxDate && data.minDate > data.maxDate)
      {return 'The earliest date is after the latest.';}
    if (data.suggestDays != null && !(Number(data.suggestDays) >= 0 && Number(data.suggestDays) <= 9))
      {return 'Offer between 0 and 9 dates.';}
  }
  if (type === 'send_form') {
    if (!data.fields?.length || data.fields.length > 20) return 'Add 1–20 form fields.';
    if (new Set(data.fields.map((field) => field.key)).size !== data.fields.length)
      {return 'Form field keys must be unique.';}
    for (const field of data.fields) {
      if (!name(field.key) || !field.label?.trim())
        {return 'Each form field needs a question and a valid field key.';}
      if (
        field.type === 'select' &&
        (!field.options?.length ||
          field.options.length > 10 ||
          field.options.some((option) => !option.trim() || option.length > 24) ||
          new Set(field.options.map((option) => option.trim().toLowerCase())).size !== field.options.length)
      )
        {return 'Each choice field needs 1–10 unique choices, up to 24 characters each.';}
      const issue = validateStep('field', field);
      if (issue) return `${field.label}: ${issue}`;
    }
  }
  if (
    type === 'condition' &&
    (!data.rules?.length || data.rules.some((rule) => !rule.variable?.trim() || !rule.operator))
  )
    {return 'Add at least one condition with a variable and operator.';}
  if (
    type === 'assign_conversation' &&
    (data.assigneeType === 'team' ? !data.memberIds?.length : !data.assigneeId)
  )
    {return 'Choose an assignee.';}
  return '';
}
