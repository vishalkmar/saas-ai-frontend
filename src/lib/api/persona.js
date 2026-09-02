import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '../api-client.js';

/**
 * The persona an agent answers with (Phase 19).
 *
 * ## One query holds the whole editor
 *
 * `usePersona` returns the live version, the draft, the version history and the
 * writing guidance together, because they are one thing on screen and four
 * requests would let them disagree — a history showing v3 as live next to an
 * editor still holding v2 is a screen nobody can act on.
 *
 * Every mutation invalidates that one key, so the screen is never partly stale.
 */

export const personaKeys = {
  all: ['persona'],
  workspace: (agentId) => ['persona', 'workspace', agentId],
  guidance: () => ['persona', 'guidance'],
};

export function usePersona(agentId) {
  return useQuery({
    queryKey: personaKeys.workspace(agentId),
    queryFn: ({ signal }) => api.get(`/tenant/agents/${agentId}/prompt`, { signal }),
    select: (payload) => payload.data,
    enabled: Boolean(agentId),
  });
}

/**
 * Writing guidance (module 19.07).
 *
 * Served by the backend rather than written into this component, because every
 * rule in it describes something the platform actually does — and advice that
 * drifts from the behaviour it describes is worse than none.
 */
export function usePromptGuidance() {
  return useQuery({
    queryKey: personaKeys.guidance(),
    queryFn: ({ signal }) => api.get('/tenant/prompt/guidance', { signal }),
    select: (payload) => payload.data.sections,
    staleTime: Infinity,
  });
}

export function useSaveDraft(agentId) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (body) => api.put(`/tenant/agents/${agentId}/prompt/draft`, body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: personaKeys.workspace(agentId) }),
  });
}

export function useDiscardDraft(agentId) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => api.delete(`/tenant/agents/${agentId}/prompt/draft`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: personaKeys.workspace(agentId) }),
  });
}

export function usePublishDraft(agentId) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => api.post(`/tenant/agents/${agentId}/prompt/publish`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: personaKeys.workspace(agentId) }),
  });
}

export function useRollback(agentId) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (version) =>
      api.post(`/tenant/agents/${agentId}/prompt/versions/${version}/rollback`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: personaKeys.workspace(agentId) }),
  });
}

/**
 * Try a configuration before publishing it (module 19.04).
 *
 * Deliberately **not** a query. A preview is a thing somebody asks for, costs a
 * model call, and must not re-run because a cache went stale or a window
 * regained focus.
 *
 * The config sent is what is on screen, not what was last saved — the gap
 * between those two is exactly where a customer stops trusting a preview.
 */
export function usePreview(agentId) {
  return useMutation({
    mutationFn: ({ question, config, run = true }) =>
      api.post(`/tenant/agents/${agentId}/prompt/preview`, { question, config, run }),
  });
}
