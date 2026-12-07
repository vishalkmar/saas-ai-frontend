import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '../api-client.js';
import { apiKeyKeys } from './api-keys.js';
import { tenantKeys } from './tenant.js';

/**
 * A workspace's AI agents (`/v1/ai-agents`): up to five, each trained on its
 * own data and with keys of its own.
 */

export const agentKeys = {
  all: ['ai-agents'],
  list: () => ['ai-agents', 'list'],
};

export function useAiAgents() {
  return useQuery({
    queryKey: agentKeys.list(),
    queryFn: ({ signal }) => api.get('/ai-agents', { signal }),
    select: (payload) => payload.data,
  });
}

/** Every screen that lists agents or keys must see a change at once. */
function useAgentMutation(mutationFn) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: agentKeys.all }),
        queryClient.invalidateQueries({ queryKey: tenantKeys.all }),
        queryClient.invalidateQueries({ queryKey: apiKeyKeys.all }),
      ]),
  });
}

export function useCreateAgent() {
  return useAgentMutation((input) => api.post('/ai-agents', input).then((payload) => payload.data));
}

export function useUpdateAgent() {
  return useAgentMutation(({ id, ...patch }) => api.patch(`/ai-agents/${id}`, patch));
}

export function useDeleteAgent() {
  return useAgentMutation((id) => api.delete(`/ai-agents/${id}`));
}

export function useIssueAgentKey() {
  return useAgentMutation(({ id, type }) =>
    api.post(`/ai-agents/${id}/keys`, { type }).then((payload) => payload.data),
  );
}
