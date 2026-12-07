import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '../api-client.js';

/**
 * The Inbox (Phase 39). Polled rather than pushed: the list every few seconds,
 * the open thread a little faster. A conversation is a few messages a minute
 * at most, and polling needs nothing the hosting does not already have.
 */

export const inboxKeys = {
  all: ['inbox'],
  counts: ['inbox', 'counts'],
  list: (filters) => ['inbox', 'list', filters],
  thread: (id) => ['inbox', 'thread', id],
  notes: (id) => ['inbox', 'notes', id],
  assignees: ['inbox', 'assignees'],
};

export const FOLDERS = [
  { key: 'all', label: 'All Chats' },
  { key: 'new', label: 'New' },
  { key: 'open', label: 'Open' },
  { key: 'resolved', label: 'Resolved' },
  { key: 'spam', label: 'Spam' },
];

export const INBOX_CHANNEL_LABELS = { WHATSAPP: 'WhatsApp', WEB_WIDGET: 'LiveChat', EMAIL: 'Email', VOICE: 'Voice', TELEGRAM: 'Telegram' };

export function useInboxCounts() {
  return useQuery({
    queryKey: inboxKeys.counts,
    queryFn: ({ signal }) => api.get('/inbox/counts', { signal }),
    select: (payload) => payload.data,
    refetchInterval: 10_000,
  });
}

export function useInboxList(filters) {
  return useQuery({
    queryKey: inboxKeys.list(filters),
    queryFn: ({ signal }) => api.get('/inbox/conversations', { query: clean(filters), signal }),
    select: (payload) => payload.data,
    refetchInterval: 5_000,
    placeholderData: (previous) => previous,
  });
}

export function useThread(id) {
  return useQuery({
    queryKey: inboxKeys.thread(id),
    queryFn: ({ signal }) => api.get(`/inbox/conversations/${id}`, { signal }),
    select: (payload) => payload.data,
    enabled: Boolean(id),
    refetchInterval: 4_000,
  });
}

export function useNotes(id, { enabled }) {
  return useQuery({
    queryKey: inboxKeys.notes(id),
    queryFn: ({ signal }) => api.get(`/inbox/conversations/${id}/notes`, { signal }),
    select: (payload) => payload.data,
    enabled: Boolean(id) && enabled,
  });
}

export function useAssignees() {
  return useQuery({
    queryKey: inboxKeys.assignees,
    queryFn: ({ signal }) => api.get('/inbox/assignees', { signal }),
    select: (payload) => payload.data,
    staleTime: 5 * 60_000,
  });
}

/** A write that returns the thread: put it in the cache and refresh the list and counts. */
function useThreadWrite(id, fn) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (payload) => {
      if (payload?.data) queryClient.setQueryData(inboxKeys.thread(id), payload);
      queryClient.invalidateQueries({ queryKey: ['inbox', 'list'] });
      queryClient.invalidateQueries({ queryKey: inboxKeys.counts });
    },
  });
}

export const useUpdateConversation = (id) => useThreadWrite(id, (patch) => api.patch(`/inbox/conversations/${id}`, patch));
export const useUpdateContact = (id) => useThreadWrite(id, (patch) => api.patch(`/inbox/conversations/${id}/contact`, patch));
export const useIntervene = (id) => useThreadWrite(id, () => api.post(`/inbox/conversations/${id}/intervene`, {}));
export const useRelease = (id) => useThreadWrite(id, () => api.post(`/inbox/conversations/${id}/release`, {}));

export function useMarkRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.post(`/inbox/conversations/${id}/read`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inbox', 'list'] });
      queryClient.invalidateQueries({ queryKey: inboxKeys.counts });
    },
  });
}

export function useSendReply(id) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (text) => api.post(`/inbox/conversations/${id}/messages`, { text }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: inboxKeys.thread(id) });
      queryClient.invalidateQueries({ queryKey: ['inbox', 'list'] });
    },
  });
}

export function useAddNote(id) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body) => api.post(`/inbox/conversations/${id}/notes`, { body }),
    onSuccess: (payload) => queryClient.setQueryData(inboxKeys.notes(id), payload),
  });
}

/** A contact's photo or file: fetched with the session's token, shown from an object URL. */
export function useMedia(messageId, { enabled }) {
  return useQuery({
    queryKey: ['inbox', 'media', messageId],
    queryFn: async ({ signal }) => URL.createObjectURL(await api.get(`/inbox/media/${messageId}`, { raw: true, signal })),
    enabled: Boolean(messageId) && enabled,
    staleTime: Infinity,
    gcTime: 10 * 60_000,
    retry: false,
  });
}

function clean(filters) {
  return Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== '' && value != null));
}
