import { HelpCircle } from 'lucide-react';
import { useId, useState } from 'react';

/**
 * Inline help for a setting that is not obvious (Phase 34, 34.01; used by
 * 35.03 and 36.01).
 *
 * Opens on hover **and** on focus, and closes on Escape, so it works from the
 * keyboard; the text is linked with `aria-describedby`, so a screen reader
 * reads it with the control. A tooltip only on hover hides its help from
 * everyone not holding a mouse.
 *
 * @param {object} props
 * @param {import('react').ReactNode} props.content
 * @param {string} [props.label]  names the trigger; defaults to "More information"
 */
export function HelpTip({ content, label = 'More information', className = '' }) {
  const id = useId();
  const [open, setOpen] = useState(false);

  return (
    <span className={`relative inline-flex align-middle ${className}`}>
      <button
        type="button"
        aria-label={label}
        aria-describedby={open ? id : undefined}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') setOpen(false);
        }}
        className="rounded-full text-ink-subtle hover:text-ink"
      >
        <HelpCircle className="size-4" aria-hidden="true" />
      </button>
      {open ? (
        <span
          id={id}
          role="tooltip"
          className="absolute bottom-full left-1/2 z-40 mb-2 w-64 -translate-x-1/2 rounded-lg bg-surface-inverse px-3 py-2 text-xs leading-relaxed text-ink-inverse shadow-lg"
        >
          {content}
        </span>
      ) : null}
    </span>
  );
}
