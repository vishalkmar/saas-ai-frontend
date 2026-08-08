import { useId } from 'react';

/**
 * A labelled input with its error message wired up for assistive technology.
 *
 * The error is linked through `aria-describedby` and marked `role="alert"`, so
 * a screen reader announces "password is too short" instead of leaving someone
 * to work out why the form did not submit.
 */
export function Field({ label, error, hint, type = 'text', className = '', ...props }) {
  const id = useId();
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;

  // An error replaces the hint rather than sitting beside it — two competing
  // messages under one input is how people end up reading neither.
  let describedBy;
  if (error) describedBy = errorId;
  else if (hint) describedBy = hintId;

  return (
    <div className={className}>
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {label}
      </label>

      <input
        id={id}
        type={type}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={describedBy}
        className={`mt-1.5 block w-full rounded-lg border bg-surface-raised px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-brand-500/40 ${
          error ? 'border-danger' : 'border-line-strong'
        }`}
        {...props}
      />

      {error ? (
        <p id={errorId} role="alert" className="mt-1.5 text-sm text-danger">
          {error}
        </p>
      ) : null}

      {!error && hint ? (
        <p id={hintId} className="mt-1.5 text-sm text-ink-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** Form-level error, for failures that belong to no single field. */
export function FormError({ children }) {
  if (!children) return null;
  return (
    <div
      role="alert"
      className="rounded-lg border border-danger/30 bg-danger-soft px-3.5 py-3 text-sm text-danger"
    >
      {children}
    </div>
  );
}
