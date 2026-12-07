import { X } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const SIZES = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl' };

/**
 * A modal dialog (Phase 34, module 34.01).
 *
 * What makes a modal usable without a mouse, all of it here so no screen has
 * to remember it: focus moves in when it opens and back to whatever opened
 * it when it closes; Tab cycles inside it; Escape and the backdrop close it;
 * the page behind does not scroll. The four hand-built dialogs did some of
 * this each, and none did all of it.
 *
 * @param {object} props
 * @param {boolean} props.open
 * @param {() => void} props.onClose
 * @param {import('react').ReactNode} props.title
 * @param {import('react').ReactNode} [props.description]
 * @param {import('react').ReactNode} [props.footer]   the buttons, right-aligned
 * @param {'sm'|'md'|'lg'} [props.size]
 * @param {boolean} [props.dismissible]  false while something is saving
 * @param {'dimmed'|'transparent'} [props.backdrop]  visual treatment behind the panel
 * @param {'center'|'right'} [props.side]  'right' is a full-height side panel (Phase 38), for
 *   a form that sits beside the list it adds to
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  footer,
  size = 'md',
  dismissible = true,
  side = 'center',
  scrollBody = false,
  backdrop = 'dimmed',
  children,
}) {
  const id = useId();
  const panel = useRef(null);
  const returnTo = useRef(null);

  useEffect(() => {
    if (!open) return undefined;

    returnTo.current = document.activeElement;
    const first = panel.current?.querySelector('[data-autofocus]') ?? panel.current?.querySelector(FOCUSABLE);
    (first ?? panel.current)?.focus();

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = previousOverflow;
      returnTo.current?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  const onKeyDown = (event) => {
    if (event.key === 'Escape' && dismissible) {
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== 'Tab') return;

    const items = [...panel.current.querySelectorAll(FOCUSABLE)];
    if (items.length === 0) {
      event.preventDefault();
      return;
    }
    const firstItem = items[0];
    const lastItem = items.at(-1);
    if (event.shiftKey && document.activeElement === firstItem) {
      event.preventDefault();
      lastItem.focus();
    } else if (!event.shiftKey && document.activeElement === lastItem) {
      event.preventDefault();
      firstItem.focus();
    }
  };

  return createPortal(
    <div
      className={`fixed inset-0 z-50 flex ${
        side === 'right' ? 'items-stretch justify-end sm:p-3' : 'items-end justify-center p-4 sm:items-center'
      }`}
    >
      <div
        className={`absolute inset-0 ${backdrop === 'transparent' ? 'bg-transparent' : 'bg-surface-inverse/40 backdrop-blur-sm'}`}
        aria-hidden="true"
        onClick={dismissible ? onClose : undefined}
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        aria-describedby={description ? `${id}-description` : undefined}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        className={`relative w-full ${SIZES[size] ?? SIZES.md} overflow-y-auto border border-line bg-surface-raised shadow-xl focus:outline-none ${
          side === 'right'
            ? 'flex max-h-dvh flex-col sm:rounded-card'
            : scrollBody
              ? 'flex max-h-[90dvh] flex-col rounded-card'
              : 'max-h-[90dvh] rounded-card'
        }`}
      >
        <div className="flex shrink-0 items-start justify-between gap-4 px-5 pt-5">
          <div>
            <h2 id={`${id}-title`} className="text-base font-semibold text-ink">
              {title}
            </h2>
            {description ? (
              <p id={`${id}-description`} className="mt-1 text-sm text-ink-muted">
                {description}
              </p>
            ) : null}
          </div>
          {dismissible ? (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="-mr-1 rounded-lg p-1 text-ink-muted hover:bg-surface-sunken hover:text-ink"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        {children ? (
          <div
            className={`px-5 pt-4 text-sm text-ink ${side === 'right' || scrollBody ? 'min-h-0 flex-1 overflow-y-auto pb-4' : ''}`}
          >
            {children}
          </div>
        ) : null}

        {footer ? (
          <div
            className={`flex shrink-0 flex-col-reverse gap-2 border-t border-line px-5 py-4 sm:flex-row sm:justify-end ${
              side === 'right' ? 'bg-surface-sunken' : 'mt-5'
            }`}
          >
            {footer}
          </div>
        ) : (
          <div className="pb-5" />
        )}
      </div>
    </div>,
    document.body,
  );
}
