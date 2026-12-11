import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '@/lib/api-client.js';

/**
 * Data Sync (2026-12-11): how one agent stays in step with the customer's
 * platform — the push API and its key, URL feeds, database queries, records.
 */

export const dataSyncKeys = {
  all: ['data-sync'],
  agent: (agentId) => ['data-sync', agentId],
  records: (agentId, query) => ['data-sync', agentId, 'records', query ?? ''],
};

export function useDataSync(agentId) {
  return useQuery({
    queryKey: dataSyncKeys.agent(agentId),
    queryFn: ({ signal }) => api.get(`/data-sync/agents/${agentId}`, { signal }).then((payload) => payload.data),
    enabled: Boolean(agentId),
    // A sync may be running in the background; its result shows up on its own.
    refetchInterval: 15_000,
  });
}

export function useSyncRecords(agentId, query) {
  return useQuery({
    queryKey: dataSyncKeys.records(agentId, query),
    queryFn: ({ signal }) =>
      api
        .get(`/data-sync/agents/${agentId}/records`, { signal, query: { limit: 50, ...(query ? { q: query } : {}) } })
        .then((payload) => payload.data),
    enabled: Boolean(agentId),
    refetchInterval: 15_000,
  });
}

function useInvalidating(mutationFn, agentId) {
  const client = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => client.invalidateQueries({ queryKey: dataSyncKeys.agent(agentId) }),
  });
}

/** A new sync key; returns `{ key, keyPrefix }` — the key, once. */
export const useIssueSyncKey = (agentId) =>
  useInvalidating(() => api.post(`/data-sync/agents/${agentId}/key`, {}).then((payload) => payload.data), agentId);

export const useCreateSync = (agentId) =>
  useInvalidating((body) => api.post(`/data-sync/agents/${agentId}/syncs`, body).then((payload) => payload.data), agentId);

export const usePreviewSync = (agentId) =>
  useMutation({
    mutationFn: (body) => api.post(`/data-sync/agents/${agentId}/preview`, body).then((payload) => payload.data),
  });

export const useUpdateSync = (agentId) =>
  useInvalidating(({ id, ...patch }) => api.patch(`/data-sync/syncs/${id}`, patch).then((payload) => payload.data), agentId);

export const useRunSync = (agentId) =>
  useInvalidating((id) => api.post(`/data-sync/syncs/${id}/run`, {}).then((payload) => payload.data), agentId);

export const useDeleteSync = (agentId) =>
  useInvalidating((id) => api.delete(`/data-sync/syncs/${id}`).then((payload) => payload.data), agentId);
