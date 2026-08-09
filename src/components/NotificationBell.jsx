import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Bell, CheckCheck, Info, TriangleAlert } from 'lucide-react';

import {
  useMarkAllRead,
  useMarkRead,
  useNotificationStream,
  useNotifications,
} from '@/lib/api/notifications.js';
import { formatDateTime } from '@/lib/format.js';

const LEVEL = {
  INFO: { icon: Info, className: 'text-slate-400' },
  SUCCESS: { icon: CheckCheck, className: 'text-emerald-500' },
  WARNING: { icon: TriangleAlert, className: 'text-amber-500' },
  CRITICAL: { icon: AlertTriangle, className: 'text-red-500' },
};

/**
 * The notification bell (module 11.06).
 *
 * Live where the connection allows, polled where it does not — see
 * `useNotificationStream` for why both.
 *
 * @param {object} props
 * @param {string} props.allTo  where "See everything" goes for this realm
 */
export function NotificationBell({ allTo = '/app/notifications' }) {
  const [open, setOpen] = useState(false);
  const panelRef = useRef(null);
  const buttonRef = useRef(null);

  const { data } = useNotifications({ limit: 12 });
  const markRead = useMarkRead();
  const markAllRead = useMarkAllRead();

  useNotificationStream({ enabled: true });

  const notifications = data?.data ?? [];
  const unread = data?.unread ?? 0;

  // Close on an outside click or Escape. Both, because a dropdown that only
  // closes one way is a dropdown somebody gets stuck in.
  useEffect(() => {
    if (!open) return undefined;

    const onPointerDown = (event) => {
      if (panelRef.current?.contains(event.target) || buttonRef.current?.contains(event.target)) {
        return;
      }
      setOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
        className="relative rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
      >
        <Bell className="size-5" aria-hidden />
        {unread > 0 ? (
          <span
            aria-hidden
            className="absolute right-1 top-1 flex min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-semibold leading-4 text-white"
          >
            {unread > 99 ? '99+' : unread}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          ref={panelRef}
          role="dialog"
          aria-label="Notifications"
          className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900 sm:w-96"
        >
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5 dark:border-slate-800">
            <span className="text-sm font-semibold text-slate-900 dark:text-white">Notifications</span>
            {unread > 0 ? (
              <button
                type="button"
                onClick={() => markAllRead.mutate()}
                disabled={markAllRead.isPending}
                className="text-xs font-medium text-indigo-600 hover:underline disabled:opacity-50 dark:text-indigo-400"
              >
                Mark all read
              </button>
            ) : null}
          </div>

          <div className="max-h-96 overflow-y-auto">
            {notifications.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-slate-400">
                Nothing yet. This is where you will hear about payments, contracts and your agents.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {notifications.map((n) => {
                  const tone = LEVEL[n.level] ?? LEVEL.INFO;
                  const Icon = tone.icon;

                  const content = (
                    <div className="flex gap-3">
                      <Icon className={`mt-0.5 size-4 shrink-0 ${tone.className}`} aria-hidden />
                      <div className="min-w-0">
                        <p
                          className={`text-sm ${n.readAt ? 'text-slate-500' : 'font-medium text-slate-900 dark:text-white'}`}
                        >
                          {n.title}
                        </p>
                        {n.body ? <p className="mt-0.5 truncate text-xs text-slate-500">{n.body}</p> : null}
                        <p className="mt-1 text-xs text-slate-400">{formatDateTime(n.createdAt)}</p>
                      </div>
                      {!n.readAt ? (
                        <span
                          aria-hidden
                          className="ml-auto mt-1.5 size-2 shrink-0 rounded-full bg-indigo-500"
                        />
                      ) : null}
                    </div>
                  );

                  return (
                    <li key={n.id}>
                      {n.link ? (
                        <Link
                          to={n.link}
                          onClick={() => {
                            if (!n.readAt) markRead.mutate([n.id]);
                            setOpen(false);
                          }}
                          className="block px-4 py-3 transition hover:bg-slate-50 dark:hover:bg-slate-800/40"
                        >
                          {content}
                        </Link>
                      ) : (
                        <button
                          type="button"
                          onClick={() => !n.readAt && markRead.mutate([n.id])}
                          className="block w-full px-4 py-3 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/40"
                        >
                          {content}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <Link
            to={allTo}
            onClick={() => setOpen(false)}
            className="block border-t border-slate-100 px-4 py-2.5 text-center text-sm font-medium text-indigo-600 transition hover:bg-slate-50 dark:border-slate-800 dark:text-indigo-400 dark:hover:bg-slate-800/40"
          >
            See everything
          </Link>
        </div>
      ) : null}
    </div>
  );
}
