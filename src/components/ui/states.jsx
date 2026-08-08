import { AlertTriangle, Inbox, Loader2, WifiOff } from 'lucide-react';

import { Button } from './Button.jsx';

/**
 * Loading, empty and error views.
 *
 * Every phase's Definition of Done requires all three states on every screen,
 * so they live here as one consistent set rather than being improvised per
 * screen — an empty table and a failed request must never look identical.
 */

export function Spinner({ className = '' }) {
  return <Loader2 className={`animate-spin ${className}`} aria-hidden="true" />;
}

export function LoadingState({ label = 'Loading…', className = '' }) {
  return (
    <div
      className={`flex flex-col items-center justify-center gap-3 px-6 py-14 text-ink-muted ${className}`}
      role="status"
      aria-live="polite"
    >
      <Spinner className="size-6 text-brand-500" />
      <p className="text-sm">{label}</p>
    </div>
  );
}

/** Skeleton rows, for lists whose shape is known before the data arrives. */
export function SkeletonRows({ rows = 4, className = '' }) {
  return (
    <div className={`space-y-3 p-5 ${className}`} aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-10 animate-pulse rounded-lg bg-surface-sunken" />
      ))}
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, description, action, className = '' }) {
  return (
    <div className={`flex flex-col items-center justify-center px-6 py-14 text-center ${className}`}>
      <div className="mb-4 rounded-full bg-surface-sunken p-3">
        <Icon className="size-6 text-ink-subtle" aria-hidden="true" />
      </div>
      <h3 className="text-sm font-semibold text-ink">{title}</h3>
      {description ? <p className="mt-1 max-w-sm text-sm text-ink-muted">{description}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

/**
 * @param {object} props
 * @param {import('@/lib/api-client.js').ApiError|Error} [props.error]
 * @param {() => void} [props.onRetry]
 */
export function ErrorState({ error, onRetry, className = '' }) {
  const isOffline = error?.code === 'NETWORK_ERROR';
  const Icon = isOffline ? WifiOff : AlertTriangle;

  return (
    <div
      className={`flex flex-col items-center justify-center px-6 py-14 text-center ${className}`}
      role="alert"
    >
      <div className="mb-4 rounded-full bg-danger-soft p-3">
        <Icon className="size-6 text-danger" aria-hidden="true" />
      </div>
      <h3 className="text-sm font-semibold text-ink">
        {isOffline ? 'Cannot reach the server' : 'Something went wrong'}
      </h3>
      <p className="mt-1 max-w-md text-sm text-ink-muted">
        {error?.message ?? 'An unexpected error occurred.'}
      </p>
      {/* The request id is what support needs to find this exact failure in the
          logs — surfacing it turns "it broke" into a one-query investigation. */}
      {error?.requestId ? (
        <p className="mt-2 font-mono text-xs text-ink-subtle">Reference: {error.requestId}</p>
      ) : null}
      {onRetry ? (
        <Button variant="secondary" size="sm" className="mt-5" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </div>
  );
}
