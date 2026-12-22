import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api, getAccessToken } from '../api-client.js';

export const notificationKeys = {
  all: ['notifications'],
  list: (filters) => ['notifications', 'list', filters],
  preferences: () => ['notifications', 'preferences'],
  adminConfig: () => ['notifications', 'admin-config'],
  adminHealth: () => ['notifications', 'admin-health'],
};

export function useNotifications({ unreadOnly = false, limit = 50 } = {}) {
  return useQuery({
    queryKey: notificationKeys.list({ unreadOnly, limit }),
    queryFn: ({ signal }) => api.get('/notifications', { query: { unreadOnly, limit }, signal }),
    /*
     * A poll, on top of the live stream.
     *
     * The stream is an optimisation and is explicitly allowed to miss things —
     * it is in-process on the server, so a second instance would not reach this
     * browser at all. A minute's poll means the worst case is a notification
     * arriving a minute late rather than never.
     */
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });
}

export function useMarkRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ids) => api.post('/notifications/read', { ids }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: notificationKeys.all }),
  });
}

export function useMarkAllRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.post('/notifications/read-all', {}),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: notificationKeys.all }),
  });
}

export function useNotificationPreferences() {
  return useQuery({
    queryKey: notificationKeys.preferences(),
    queryFn: ({ signal }) => api.get('/notifications/preferences', { signal }),
    select: (payload) => payload.data,
  });
}

export function useSetPreference() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body) => api.put('/notifications/preferences', body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: notificationKeys.all }),
  });
}

// --- admin -------------------------------------------------------------------

export function useNotificationConfig() {
  return useQuery({
    queryKey: notificationKeys.adminConfig(),
    queryFn: ({ signal }) => api.get('/admin/notifications/config', { signal }),
    select: (payload) => payload.data,
  });
}

export function useSetNotificationConfig() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body) => api.put('/admin/notifications/config', body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: notificationKeys.all }),
  });
}

export function useNotificationHealth() {
  return useQuery({
    queryKey: notificationKeys.adminHealth(),
    queryFn: ({ signal }) => api.get('/admin/notifications/health', { signal }),
    select: (payload) => payload.data,
    staleTime: 30_000,
  });
}

// --- the live stream ---------------------------------------------------------

/**
 * Subscribe to the SSE stream and refresh the list when something arrives.
 *
 * ## Why this does not append to the cache
 *
 * A pushed frame carries enough to *tell* the user something happened, but not
 * the row's id — and without an id there is no way to mark it read. Refetching
 * on a push is one extra request for an event that is, by definition, rare, and
 * it keeps one source of truth for what is in the list.
 *
 * ## Why `EventSource` is not used
 *
 * `EventSource` cannot send an `Authorization` header. This API takes a bearer
 * token in memory, not a cookie, so the stream is opened with `fetch` and read
 * as a stream — which also means it inherits the client's token refresh.
 *
 * The cost is losing `EventSource`'s automatic reconnect, so the reconnect is
 * written here: a backoff that gives up after a few tries and leaves the poll
 * to carry on. A stream that reconnects forever against a server that is down
 * is a client hammering a server that is down.
 */
export function useNotificationStream({ enabled = true } = {}) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!enabled) return undefined;

    const controller = new AbortController();
    let attempt = 0;
    let timer = null;
    let stopped = false;

    async function connect() {
      try {
        const response = await fetch('/v1/notifications/stream', {
          signal: controller.signal,
          credentials: 'include',
          // Read on every connect: the token changes every few minutes.
          headers: { Accept: 'text/event-stream', Authorization: `Bearer ${getAccessToken()}` },
        });

        if (!response.ok || !response.body) throw new Error(`Stream failed: ${response.status}`);

        attempt = 0;
        const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();

        let buffer = '';
        for (;;) {
          const { value, done } = await reader.read();
          // Closed by the server or a proxy: come back, rather than go quiet.
          if (done) throw new Error('Stream closed');

          buffer += value;
          // SSE frames are separated by a blank line. Anything after the last
          // one is a partial frame and stays in the buffer.
          const frames = buffer.split('\n\n');
          buffer = frames.pop() ?? '';

          for (const frame of frames) {
            if (!frame.includes('event: notification')) continue;
            queryClient.invalidateQueries({ queryKey: notificationKeys.all });
          }
        }
      } catch {
        // The reason is not actionable — a dropped stream is a dropped stream,
        // and the poll carries on regardless.
        if (controller.signal.aborted || stopped) return;

        attempt += 1;
        // Four tries, then stop. The 60-second poll still runs, so giving up
        // costs latency rather than correctness.
        if (attempt > 4) return;

        timer = setTimeout(connect, Math.min(1000 * 2 ** attempt, 30_000));
      }
    }

    connect();

    return () => {
      stopped = true;
      controller.abort();
      if (timer) clearTimeout(timer);
    };
  }, [enabled, queryClient]);
}
