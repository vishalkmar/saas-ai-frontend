import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '../api-client.js';

/**
 * Bots (Phase 38): the list, the editor, publishing, the Logs tab and the
 * editor's test chat.
 */

export const botKeys = {
  all: ['bots'],
  list: (filters) => ['bots', 'list', filters],
  one: (id) => ['bots', 'one', id],
  options: ['bots', 'options'],
  sessions: (id) => ['bots', 'sessions', id],
  test: (id, sessionId) => ['bots', 'test', id, sessionId],
};

export const CHANNEL_LABELS = { WHATSAPP: 'WhatsApp', WEB_WIDGET: 'LiveChat', TELEGRAM: 'Telegram' };

export const BOT_TYPES = [
  {
    value: 'KEYWORD',
    label: 'Keyword bot',
    description: 'Starts when a message matches one of its trigger phrases.',
  },
  {
    value: 'DEFAULT',
    label: 'Default bot',
    description: 'Starts on any message no keyword bot matched, before the AI agent answers.',
  },
];

export function useBots(filters = {}) {
  return useQuery({
    queryKey: botKeys.list(filters),
    queryFn: ({ signal }) => api.get('/bots', { query: filters, signal }),
    select: (payload) => payload.data,
  });
}

export function useBot(id) {
  return useQuery({
    queryKey: botKeys.one(id),
    queryFn: ({ signal }) => api.get(`/bots/${id}`, { signal }),
    select: (payload) => payload.data,
    enabled: Boolean(id),
    // The editor holds unsaved work; a background refetch must never replace it.
    refetchOnWindowFocus: false,
  });
}

export function useBotOptions() {
  return useQuery({
    queryKey: botKeys.options,
    queryFn: ({ signal }) => api.get('/bots/options', { signal }),
    select: (payload) => payload.data,
    staleTime: 60_000,
  });
}

export function useBotSessions(id, { enabled = true, includeTests = true } = {}) {
  return useQuery({
    queryKey: [...botKeys.sessions(id), includeTests],
    queryFn: ({ signal }) =>
      api.get(`/bots/${id}/sessions`, { query: includeTests ? { tests: 'true' } : {}, signal }),
    select: (payload) => payload.data,
    enabled: Boolean(id) && enabled,
    refetchInterval: 15_000,
  });
}

/** Writes that change a bot: every one refreshes the list and the bot itself. */
function useBotMutation(fn, { refreshOne = true } = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (payload) => {
      queryClient.invalidateQueries({ queryKey: ['bots', 'list'] });
      const bot = payload?.data;
      if (refreshOne && bot?.id) queryClient.setQueryData(botKeys.one(bot.id), payload);
    },
  });
}

export const useCreateBot = () => useBotMutation((body) => api.post('/bots', body));
export const useUpdateBot = (id) => useBotMutation((body) => api.patch(`/bots/${id}`, body));
export const useSaveFlow = (id) => useBotMutation((flow) => api.put(`/bots/${id}/flow`, { flow }));
export const usePublishBot = () => useBotMutation((id) => api.post(`/bots/${id}/publish`, {}));
export const useUnpublishBot = () => useBotMutation((id) => api.post(`/bots/${id}/unpublish`, {}));
export const useDuplicateBot = () => useBotMutation((id) => api.post(`/bots/${id}/duplicate`, {}), { refreshOne: false });

export function useDeleteBot() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.delete(`/bots/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: botKeys.all }),
  });
}

export function useTestApi() {
  return useMutation({ mutationFn: (body) => api.post('/bots/test-api', body).then((payload) => payload.data) });
}

// --- the test chat -----------------------------------------------------------

export function useStartTest(botId) {
  return useMutation({
    mutationFn: (text) => api.post(`/bots/${botId}/test`, { text }).then((payload) => payload.data),
  });
}

export function useReplyTest(botId) {
  return useMutation({
    mutationFn: ({ sessionId, ...message }) =>
      api.post(`/bots/${botId}/test/${sessionId}`, message).then((payload) => payload.data),
  });
}

/** Polls while a Delay step is sleeping, so its next message appears on its own. */
export function useTestSession(botId, sessionId, { sleeping }) {
  return useQuery({
    queryKey: botKeys.test(botId, sessionId),
    queryFn: ({ signal }) => api.get(`/bots/${botId}/test/${sessionId}`, { signal }),
    select: (payload) => payload.data,
    enabled: Boolean(sessionId) && sleeping,
    refetchInterval: sleeping ? 1500 : false,
  });
}
