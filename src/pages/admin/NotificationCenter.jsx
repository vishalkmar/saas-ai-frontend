import { AlertTriangle, Info } from 'lucide-react';

import { Badge } from '@/components/ui/Badge.jsx';
import { Card, CardBody, CardHeader, StatTile } from '@/components/ui/Card.jsx';
import { ErrorState, SkeletonRows } from '@/components/ui/states.jsx';
import { useAuth } from '@/lib/auth-context.jsx';
import {
  useNotificationConfig,
  useNotificationHealth,
  useSetNotificationConfig,
} from '@/lib/api/notifications.js';
import { formatEnum } from '@/lib/format.js';

const SCOPE_TONE = { ADMIN: 'info', TENANT: 'success', BOTH: 'warning' };
const LEVEL_TONE = { INFO: 'neutral', SUCCESS: 'success', WARNING: 'warning', CRITICAL: 'danger' };

/**
 * The Notification Center (module 11.05).
 *
 * This screen sets the **system default** — what everybody receives who has not
 * chosen otherwise. A person's own choices live on their notifications page and
 * override whatever is set here.
 *
 * That distinction is on the screen, not just in the code, because "I turned it
 * off and people still get it" is the obvious confusion and the answer is that
 * they overrode it.
 */
export function NotificationCenter() {
  const { user } = useAuth();
  const { data: config, isPending, error, refetch } = useNotificationConfig();
  const { data: health } = useNotificationHealth();
  const setConfig = useSetNotificationConfig();

  const mayConfigure = user?.role === 'SUPER_ADMIN';

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Notification Center</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Which events are delivered on which channels, by default.
        </p>
      </header>

      {health ? (
        <div className="grid gap-4 sm:grid-cols-4">
          <StatTile
            label="Events (7 days)"
            value={String(Object.values(health.events).reduce((a, b) => a + b, 0))}
            hint={`${health.catalogSize} in the catalog`}
          />
          <StatTile label="Unread" value={String(health.unreadNotifications)} hint="Across everybody" />
          <StatTile
            label="Dead webhooks"
            value={String(health.webhooks.dead)}
            tone={health.webhooks.dead > 0 ? 'danger' : 'default'}
            hint="Retries exhausted"
          />
          <StatTile label="Awaiting digest" value={String(health.digestQueue)} hint="Batched, unread" />
        </div>
      ) : null}

      {health && !health.stream.crossInstance ? (
        <p className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
          <Info className="mt-0.5 size-4 shrink-0 text-slate-400" aria-hidden />
          <span>
            Live delivery is in-process, so it reaches {health.stream.connections} connection
            {health.stream.connections === 1 ? '' : 's'} on this instance only. Everyone else picks
            notifications up on their next refresh — nothing is lost, it just arrives a little later.
          </span>
        </p>
      ) : null}

      {!mayConfigure ? (
        <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
          You can read this configuration. Changing a default is Super Admin only — it changes what every
          person on the platform receives.
        </p>
      ) : null}

      <Card>
        <CardHeader
          title="Event → channel"
          description="The default for anyone who has not set their own preference. Individual choices override these."
        />
        <CardBody className="overflow-x-auto p-0">
          {isPending ? (
            <SkeletonRows rows={10} className="p-4" />
          ) : error ? (
            <ErrorState error={error} onRetry={refetch} />
          ) : (
            <table className="w-full text-sm">
              <caption className="sr-only">Default delivery channels by event</caption>
              <thead className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500 dark:border-slate-700">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Event
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Scope
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Level
                  </th>
                  {['IN_APP', 'EMAIL', 'WEBHOOK'].map((c) => (
                    <th key={c} scope="col" className="px-4 py-3 text-center font-medium">
                      {c === 'IN_APP' ? 'In app' : formatEnum(c)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {config.map((event) => (
                  <tr key={event.type}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900 dark:text-white">{event.description}</p>
                      <p className="mt-0.5 flex items-center gap-2 font-mono text-xs text-slate-400">
                        {event.type}
                        {event.digestible ? <Badge tone="neutral">Batched</Badge> : null}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={SCOPE_TONE[event.scope] ?? 'neutral'}>{event.scope}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={LEVEL_TONE[event.level] ?? 'neutral'}>{formatEnum(event.level)}</Badge>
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
                              disabled={!mayConfigure || setConfig.isPending}
                              onChange={(e) =>
                                setConfig.mutate({
                                  eventType: event.type,
                                  channel: channel.channel,
                                  enabled: e.target.checked,
                                })
                              }
                              className="size-4 rounded border-slate-300 disabled:opacity-40"
                            />
                          </label>
                        ) : (
                          /*
                            A dash, not a disabled switch. The catalog is the
                            floor — this channel is not available for this event
                            at all, and a switch that cannot move reads as a bug.
                          */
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
          )}
        </CardBody>
      </Card>

      {health && health.webhooks.dead > 0 ? (
        <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-100">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            {health.webhooks.dead} webhook{health.webhooks.dead === 1 ? '' : 's'} exhausted every retry and
            will not be tried again. The customer&rsquo;s endpoint was unreachable for about a day.
          </span>
        </p>
      ) : null}

      <p className="text-xs text-slate-400">
        Every event, its payload and its delivery rules are documented in <code>docs/events.md</code> in the
        API repository.
      </p>
    </div>
  );
}
