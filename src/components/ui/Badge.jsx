import { STATUS_TONES } from './status-tones.js';

const TONES = {
  neutral: 'bg-surface-sunken text-ink-muted border-line',
  brand: 'bg-brand-50 text-brand-700 border-brand-100',
  success: 'bg-success-soft text-success border-transparent',
  warning: 'bg-warning-soft text-ink border-transparent',
  danger: 'bg-danger-soft text-danger border-transparent',
  info: 'bg-info-soft text-info border-transparent',
};

/**
 * A status pill. Pass an explicit `tone`, or pass a backend status enum as the
 * child and the tone is looked up from the shared status map.
 */
export function Badge({ tone, children, className = '' }) {
  const resolved = tone ?? STATUS_TONES[String(children)] ?? 'neutral';

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${
        TONES[resolved] ?? TONES.neutral
      } ${className}`}
    >
      {children}
    </span>
  );
}
