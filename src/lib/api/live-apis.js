import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '../api-client.js';

/**
 * Live API Integration (2026-11-18): read-only APIs the agent may call.
 * Backend: `/v1/training/agents/:agentId/live-apis`.
 */

export const liveApiKeys = { all: (agentId) => ['live-apis', agentId] };
const base = (agentId) => `/training/agents/${agentId}/live-apis`;

export function useLiveApis(agentId) {
  return useQuery({
    queryKey: liveApiKeys.all(agentId),
    queryFn: ({ signal }) => api.get(base(agentId), { signal }),
    select: (payload) => payload.data,
    enabled: Boolean(agentId),
  });
}

function useLiveMutation(agentId, mutationFn) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: liveApiKeys.all(agentId) }),
  });
}

export const useCreateLiveApi = (agentId) =>
  useLiveMutation(agentId, (body) => api.post(base(agentId), body).then((r) => r.data));

export const useUpdateLiveApi = (agentId) =>
  useLiveMutation(agentId, ({ id, ...patch }) =>
    api.patch(`${base(agentId)}/${id}`, patch).then((r) => r.data),
  );

export const useDeleteLiveApi = (agentId) =>
  useLiveMutation(agentId, (id) => api.delete(`${base(agentId)}/${id}`).then((r) => r.data));

/** One real call with typed values; refreshes the "last tested" status. */
export const useTestLiveApi = (agentId) =>
  useLiveMutation(agentId, ({ id, values, question }) =>
    api
      .post(`${base(agentId)}/${id}/test`, { values, ...(question ? { question } : {}) })
      .then((r) => r.data),
  );

/** `{{name}}` placeholders in a URL, so the form can offer them as parameters. */
export function placeholdersOf(url) {
  return [...String(url ?? '').matchAll(/\{\{\s*([a-zA-Z][a-zA-Z0-9_]*)\s*\}\}/g)].map((m) => m[1]);
}
