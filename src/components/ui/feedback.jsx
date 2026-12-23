import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { Button } from './Button.jsx';
import { Dialog } from './Dialog.jsx';
import { safeHref } from '../../lib/safe-url.js';

/**
 * Confirmations and toasts (Phase 34, module 34.01), behind one provider
 * mounted once in main.jsx.
 *
 * `useConfirm()` replaces `window.confirm`, which the screens used for
 * removing a document and a team member. The browser's box cannot say what
 * will be lost, cannot mark the button as destructive, looks like a phishing
 * prompt, and is blocked outright in some embedded browsers.
 *
 * `useToast()` says that something worked. Before this a saved setting gave
 * no sign at all, so people saved twice.
 */

const FeedbackContext = createContext(null);

const TOAST_MS = 5000;
const TONES = {
  success: { icon: CheckCircle2, className: 'text-success' },
  error: { icon: AlertTriangle, className: 'text-danger' },
  info: { icon: Info, className: 'text-info' },
};

function Toast({ toast, onDismiss }) {
  const [paused, setPaused] = useState(false);
  const { icon: Icon, className } = TONES[toast.tone] ?? TONES.info;

  useEffect(() => {
    // Errors stay until dismissed: they are what someone needs to read.
    if (paused || toast.tone === 'error') return undefined;
    const timer = setTimeout(() => onDismiss(toast.id), TOAST_MS);
    return () => clearTimeout(timer);
  }, [paused, toast, onDismiss]);

  return (
    <li
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="pointer-events-auto flex w-full items-start gap-3 rounded-card border border-line bg-surface-raised p-4 shadow-lg"
    >
      <Icon className={`mt-0.5 size-5 shrink-0 ${className}`} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-ink">{toast.message}</p>
        {toast.description ? <p className="mt-0.5 text-sm text-ink-muted">{toast.description}</p> : null}
        {toast.action ? (
          <a href={safeHref(toast.action.href)} className="mt-1 inline-block text-sm font-medium text-link hover:underline">
            {toast.action.label}
          </a>
        ) : null}
      </div>
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        aria-label="Dismiss"
        className="rounded-md p-0.5 text-ink-muted hover:text-ink"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </li>
  );
}

export function FeedbackProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [request, setRequest] = useState(null);
  const counter = useRef(0);

  const dismiss = useCallback((id) => setToasts((all) => all.filter((t) => t.id !== id)), []);

  const push = useCallback((tone, message, options = {}) => {
    counter.current += 1;
    const id = counter.current;
    // At most three on screen: a fourth would cover what someone is doing.
    // A plan limit was reached (Phase 48.5): say what to do about it, with a way there.
    const quota = options.error?.code === 'QUOTA_EXCEEDED';
    const action = options.action ?? (quota ? { label: 'See your plan and limits', href: '/app/usage' } : null);
    setToasts((all) => [...all.slice(-2), { id, tone, message, description: options.description, action }]);
    return id;
  }, []);

  const toast = useMemo(
    () => ({
      success: (message, options) => push('success', message, options),
      error: (message, options) => push('error', message, options),
      info: (message, options) => push('info', message, options),
      dismiss,
    }),
    [push, dismiss],
  );

  const confirm = useCallback(
    (options) =>
      new Promise((resolve) => {
        setRequest({ ...options, resolve });
      }),
    [],
  );

  const settle = (answer) => {
    request?.resolve(answer);
    setRequest(null);
  };

  const value = useMemo(() => ({ toast, confirm }), [toast, confirm]);
  const errors = toasts.filter((t) => t.tone === 'error');
  const others = toasts.filter((t) => t.tone !== 'error');

  return (
    <FeedbackContext.Provider value={value}>
      {children}

      <Dialog
        open={Boolean(request)}
        onClose={() => settle(false)}
        title={request?.title ?? 'Are you sure?'}
        description={request?.description}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => settle(false)}>
              {request?.cancelLabel ?? 'Cancel'}
            </Button>
            <Button
              variant={request?.destructive ? 'danger' : 'primary'}
              onClick={() => settle(true)}
              data-autofocus={request?.destructive ? undefined : true}
            >
              {request?.confirmLabel ?? 'Confirm'}
            </Button>
          </>
        }
      />

      {/*
        Two live regions: success and info are announced when the reader is
        free (polite); an error interrupts (assertive). One region for both
        would either shout about every save or whisper about every failure.
      */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex flex-col items-center gap-2 p-4 sm:items-end">
        <ul aria-live="polite" aria-label="Notifications" className="flex w-full max-w-sm flex-col gap-2">
          {others.map((t) => (
            <Toast key={t.id} toast={t} onDismiss={dismiss} />
          ))}
        </ul>
        <ul
          role="alert"
          aria-live="assertive"
          aria-label="Errors"
          className="flex w-full max-w-sm flex-col gap-2"
        >
          {errors.map((t) => (
            <Toast key={t.id} toast={t} onDismiss={dismiss} />
          ))}
        </ul>
      </div>
    </FeedbackContext.Provider>
  );
}

function useFeedback() {
  const context = useContext(FeedbackContext);
  if (!context) throw new Error('useToast and useConfirm need <FeedbackProvider> (mounted in main.jsx)');
  return context;
}

/** `toast.success('Saved')`, `toast.error('Could not save', { description })`. */
export const useToast = () => useFeedback().toast;

/**
 * `if (await confirm({ title, description, confirmLabel, destructive: true })) …`
 * Resolves true or false; never throws.
 */
export const useConfirm = () => useFeedback().confirm;
