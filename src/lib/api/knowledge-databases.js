import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '@/lib/api-client.js';

/**
 * Databases an agent learns from (2026-12-22): `/v1/knowledge-databases`.
 * No response ever carries a password, key or token.
 */

export const databaseKeys = {
  all: ['knowledge-databases'],
  agent: (agentId) => ['knowledge-databases', agentId],
  rows: (id, table, offset) => ['knowledge-databases', 'rows', id, table, offset],
};

const data = (payload) => payload.data;

export function useKnowledgeDatabases(agentId) {
  return useQuery({
    queryKey: databaseKeys.agent(agentId),
    queryFn: ({ signal }) => api.get(`/knowledge-databases/agents/${agentId}`, { signal }).then(data),
    enabled: Boolean(agentId),
    // Tables are learned in the background; their state updates on its own.
    refetchInterval: (query) =>
      (query.state.data ?? []).some((database) => database.status === 'SYNCING') ? 4_000 : 30_000,
  });
}

export function useTableRows(id, table, offset, limit = 50) {
  return useQuery({
    queryKey: databaseKeys.rows(id, table, offset),
    queryFn: ({ signal }) => api.get(`/knowledge-databases/${id}/rows`, { query: { table, offset, limit }, signal }).then(data),
    enabled: Boolean(id && table),
    placeholderData: keepPreviousData,
  });
}

function useRefreshing(mutationFn) {
  const client = useQueryClient();
  return useMutation({ mutationFn, onSuccess: () => client.invalidateQueries({ queryKey: databaseKeys.all }) });
}

/** Try a connection; nothing is saved. With `databaseId`, blank secrets mean "the stored ones". */
export const useTestDatabase = (agentId) =>
  useMutation({ mutationFn: (body) => api.post(`/knowledge-databases/agents/${agentId}/test`, body).then(data) });

export const useConnectDatabase = (agentId) =>
  useRefreshing((body) => api.post(`/knowledge-databases/agents/${agentId}`, body).then(data));
export const useUpdateDatabase = () =>
  useRefreshing(({ id, ...patch }) => api.patch(`/knowledge-databases/${id}`, patch).then(data));
export const useSyncDatabase = () => useRefreshing((id) => api.post(`/knowledge-databases/${id}/sync`, {}).then(data));
export const useRemoveDatabase = () => useRefreshing((id) => api.delete(`/knowledge-databases/${id}`).then(data));
