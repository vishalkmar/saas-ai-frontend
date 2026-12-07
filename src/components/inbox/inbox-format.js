/** Small formatting helpers shared by the inbox components (Phase 39). */

const TONES = [
  'bg-brand-100 text-brand-700',
  'bg-success-soft text-success',
  'bg-info-soft text-info',
  'bg-warning-soft text-ink',
  'bg-danger-soft text-danger',
];

/** The same contact always gets the same avatar colour. */
export function avatarTone(seed) {
  let hash = 0;
  for (const char of String(seed ?? '')) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return TONES[hash % TONES.length];
}

export function initials(name) {
  return (
    String(name ?? '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word[0]?.toUpperCase())
      .join('') || '?'
  );
}

const sameDay = (a, b) => a.toDateString() === b.toDateString();

/** "11:32 am" today, "Yesterday", then "14 Nov". */
export function listTime(value) {
  if (!value) return '';
  const date = new Date(value);
  const now = new Date();
  if (sameDay(date, now)) return clock(date);
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(date, yesterday)) return 'Yesterday';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

/** "2:14 pm" */
export function clock(value) {
  return new Date(value).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toLowerCase();
}

/** "11 NOV", or "Today" / "Yesterday". */
export function dayLabel(value) {
  const date = new Date(value);
  const now = new Date();
  if (sameDay(date, now)) return 'Today';
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(date, yesterday)) return 'Yesterday';
  return date
    .toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(date.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) })
    .toUpperCase();
}

export function formatPhone(value) {
  const digits = String(value ?? '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  return digits ? `+${digits}` : (value ?? '');
}

export const countLabel = (count) => (count > 99 ? '99+' : String(count ?? 0));
