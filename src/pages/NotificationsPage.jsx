import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Bell, CheckCheck, Info, TriangleAlert } from 'lucide-react';

import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '@/components/ui/Card.jsx';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import {
  useMarkAllRead,
  useMarkRead,
  useNotificationPreferences,
  useNotifications,
  useSetPreference,
} from '@/lib/api/notifications.js';
import { formatDateTime, formatEnum } from '@/lib/format.js';

const LEVEL = {
  INFO: { icon: Info, className: 'text-slate-400', tone: 'neutral' },
  SUCCESS: { icon: CheckCheck, className: 'text-emerald-500', tone: 'success' },
  WARNING: { icon: TriangleAlert, className: 'text-amber-500', tone: 'warning' },
  CRITICAL: { icon: AlertTriangle, className: 'text-red-500', tone: 'danger' },
};

/**
 * Notifications, and what you want to be told about (module 11.06).
 *
 * One component for both realms. An admin and a customer ask exactly the same
 * two questions — what happened, and what should reach me — and the API already
 * answers them from one router. Two screens would be two copies of this.
 */
export function NotificationsPage() {
  const [tab, setTab] = useState('inbox');
  const [unreadOnly, setUnreadOnly] = useState(false);

  const { data, isPending, error, refetch } = useNotifications({ unreadOnly, limit: 100 });
  const markRead = useMarkRead();
  const markAllRead = useMarkAllRead();

  const notifications = data?.data ?? [];
  const unread = data?.unread ?? 0;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Notifications</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {unread > 0 ? `${unread} unread` : 'Everything is read'}
          </p>
        </div>

        <div className="flex gap-1 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
          {[
            ['inbox', 'Inbox'],
            ['preferences', 'What reaches me'],
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setTab(value)}
              aria-pressed={tab === value}
              className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
                tab === value
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                  : 'text-slate-500'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      {tab === 'inbox' ? (
        <Card>
          <CardHeader
            title="Inbox"
            description={`${notifications.length} shown`}
            action={
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={unreadOnly}
                    onChange={(e) => setUnreadOnly(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Unread only
                </label>
                {unread > 0 ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => markAllRead.mutate()}
                    disabled={markAllRead.isPending}
                  >
                    Mark all read
                  </Button>
                ) : null}
              </div>
            }
          />
          <CardBody className="p-0">
            {isPending ? (
              <SkeletonRows rows={6} className="p-4" />
            ) : error ? (
              <ErrorState error={error} onRetry={refetch} />
            ) : notifications.length === 0 ? (
              <EmptyState
                icon={Bell}
                title={unreadOnly ? 'Nothing unread' : 'Nothing yet'}
                description="This is where payments, contracts, plan changes and your agents report in."
              />
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {notifications.map((n) => {
                  const tone = LEVEL[n.level] ?? LEVEL.INFO;
                  const Icon = tone.icon;

                  return (
                    <li key={n.id} className="flex gap-3 px-4 py-3">
                      <Icon className={`mt-0.5 size-4 shrink-0 ${tone.className}`} aria-hidden />
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-sm ${n.readAt ? 'text-slate-500' : 'font-medium text-slate-900 dark:text-white'}`}
                        >
                          {n.link ? (
                            <Link
                              to={n.link}
                              onClick={() => !n.readAt && markRead.mutate([n.id])}
                              className="hover:underline"
                            >
                              {n.title}
                            </Link>
                          ) : (
                            n.title
                          )}
                        </p>
                        {n.body ? <p className="mt-0.5 text-sm text-slate-500">{n.body}</p> : null}
                        <p className="mt-1 text-xs text-slate-400">{formatDateTime(n.createdAt)}</p>
                      </div>
                      {!n.readAt ? (
                        <Button size="sm" variant="ghost" onClick={() => markRead.mutate([n.id])}>
                          Mark read
                        </Button>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </CardBody>
        </Card>
      ) : (
        <PreferencesPanel />
      )}
    </div>
  );
}

/**
 * The per-person channel matrix.
 *
 * A channel an event does not support renders as a dash rather than a disabled
 * switch. Showing a switch that cannot move invites somebody to try it and
 * conclude the screen is broken.
 */
function PreferencesPanel() {
  const { data, isPending, error, refetch } = useNotificationPreferences();
  const setPreference = useSetPreference();

  if (isPending) return <SkeletonRows rows={8} />;
  if (error) return <ErrorState error={error} onRetry={refetch} />;

  return (
    <Card>
      <CardHeader
        title="What reaches me"
        description="Turn off what you do not want. Some messages always arrive — an invoice or a password reset is not something anybody can unsubscribe from."
      />
      <CardBody className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <caption className="sr-only">Notification channels by event</caption>
          <thead className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500 dark:border-slate-700">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">
                Event
              </th>
              {['IN_APP', 'EMAIL', 'WEBHOOK'].map((c) => (
                <th key={c} scope="col" className="px-4 py-3 text-center font-medium">
                  {c === 'IN_APP' ? 'In app' : formatEnum(c)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {data.map((event) => (
              <tr key={event.type}>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-slate-900 dark:text-white">{event.description}</span>
                    {event.digestible ? <Badge tone="neutral">Batched</Badge> : null}
                  </div>
                  <p className="mt-0.5 font-mono text-xs text-slate-400">{event.type}</p>
                </td>
                {event.channels.map((channel) => (
                  <td key={channel.channel} className="px-4 py-3 text-center">
                    {channel.available ? (
                      <label className="inline-flex items-center">
                        <span className="sr-only">
                          {channel.channel} for {event.type}
                        </span>
                        <input
                          type="checkbox"
                          checked={channel.enabled}
                          disabled={setPreference.isPending}
                          onChange={(e) =>
                            setPreference.mutate({
                              eventType: event.type,
                              channel: channel.channel,
                              enabled: e.target.checked,
                            })
                          }
                          className="size-4 rounded border-slate-300"
                        />
                      </label>
                    ) : (
                      <span className="text-slate-300" aria-label="Not available for this event">
                        —
                      </span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </CardBody>
    </Card>
  );
}
