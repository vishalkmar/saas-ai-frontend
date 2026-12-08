import { ChevronDown } from 'lucide-react';
import { useId } from 'react';

/**
 * A labelled select, matching `Field` (Phase 34, 34.01).
 *
 * The screens had 27 selects styled 27 ways, several with no label at all —
 * a select a screen reader announces as "combo box, collapsed" with nothing
 * to say what it chooses.
 *
 * @param {object} props
 * @param {string} props.label
 * @param {{value: string, label: string, disabled?: boolean}[]} [props.options]  or pass <option>s as children
 * @param {string} [props.hint]
 * @param {string} [props.error]
 * @param {boolean} [props.hideLabel]  a visible label is the default; hide it only beside a heading that says the same
 */
export function Select({
  label,
  options,
  hint,
  error,
  hideLabel = false,
  className = '',
  children,
  ...props
}) {
  const id = useId();
  let describedBy;
  if (error) describedBy = `${id}-error`;
  else if (hint) describedBy = `${id}-hint`;

  return (
    <div className={className}>
      <label htmlFor={id} className={hideLabel ? 'sr-only' : 'block text-sm font-medium text-ink'}>
        {label}
      </label>
      <div className={`relative ${hideLabel ? '' : 'mt-1.5'}`}>
        <select
          id={id}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={describedBy}
          className={`block w-full appearance-none rounded-lg border bg-surface-raised py-2 pl-3 pr-9 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-500/40 ${
            error ? 'border-danger' : 'border-line-strong'
          }`}
          {...props}
        >
          {options
            ? options.map((option) => (
                <option key={option.value} value={option.value} disabled={option.disabled}>
                  {option.label}
                </option>
              ))
            : children}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted"
          aria-hidden="true"
        />
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="mt-1.5 text-sm text-danger">
          {error}
        </p>
      ) : null}
      {!error && hint ? (
        <p id={`${id}-hint`} className="mt-1.5 text-sm text-ink-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
