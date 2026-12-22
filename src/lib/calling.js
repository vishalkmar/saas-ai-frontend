import { formatDuration } from './format.js';

/** The calling agent's words and small helpers, shared by its screens (2026-12-21). */

/** Every way a call can stand, in words a person uses. */
export const CALL_STATUS = {
  QUEUED: { label: 'Waiting', tone: 'neutral' },
  DIALING: { label: 'Dialling', tone: 'info' },
  RINGING: { label: 'Ringing', tone: 'info' },
  IN_PROGRESS: { label: 'Talking', tone: 'brand' },
  COMPLETED: { label: 'Answered', tone: 'success' },
  NO_ANSWER: { label: 'No answer', tone: 'warning' },
  BUSY: { label: 'Busy', tone: 'warning' },
  VOICEMAIL: { label: 'Voicemail', tone: 'neutral' },
  FAILED: { label: 'Failed', tone: 'danger' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
};

export const OUTCOMES = {
  INTERESTED: { label: 'Interested', tone: 'success' },
  CONVERTED: { label: 'Converted', tone: 'success' },
  CALLBACK: { label: 'Call back later', tone: 'info' },
  RESOLVED: { label: 'Resolved / informed', tone: 'success' },
  NOT_INTERESTED: { label: 'Not interested', tone: 'neutral' },
  WRONG_NUMBER: { label: 'Wrong number', tone: 'neutral' },
  DO_NOT_CALL: { label: 'Asked not to be called', tone: 'danger' },
  NO_CONVERSATION: { label: 'No real conversation', tone: 'neutral' },
};

export const PURPOSES = {
  LEAD: 'Lead qualification',
  SALES: 'Sales',
  SUPPORT: 'Support',
  REMINDER: 'Reminder',
  SURVEY: 'Survey / feedback',
  CUSTOM: 'Something else',
};

/** Statuses in which somebody is on the line, or about to be. */
export const LIVE = ['DIALING', 'RINGING', 'IN_PROGRESS'];

export const options = (labels) =>
  Object.entries(labels).map(([value, spec]) => ({ value, label: spec.label ?? spec }));

export const talkTime = (seconds) => (seconds ? formatDuration(seconds * 1000) : '—');

/** The message the server attached to one field, if it did. */
export function fieldError(error, path) {
  const list = Array.isArray(error?.details) ? error.details : [];
  return list.find((entry) => entry.path === path || entry.path?.endsWith?.(`.${path}`))?.message;
}
