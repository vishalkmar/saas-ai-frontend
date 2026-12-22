import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '../api-client.js';
import { downloadFile } from './billing.js';
import { useTenantOverview } from './tenant.js';

/**
 * AI Questions Training (2026-11-18): questions the workspace answered itself.
 * Backend: `/v1/training/agents/:agentId/answers`.
 */

export const answerKeys = {
  all: (agentId) => ['answers', agentId],
  list: (agentId, filters) => ['answers', agentId, 'list', filters ?? {}],
};

const base = (agentId) => `/training/agents/${agentId}/answers`;

/**
 * The workspace's agents and the one being trained — the default agent first,
 * so a workspace with one agent (every new one) never has to choose.
 */
export function useAgentChoice() {
  const overview = useTenantOverview(30);
  const list = overview.data?.agents?.list;
  const calling = overview.data?.agents?.calling;
  // The agent lives in the URL (`?agent=<id>`), so "Train" on My AI Agents opens
  // the studio on that agent, and every tab of the studio agrees on which one.
  const [params, setParams] = useSearchParams();
  const asked = params.get('agent');
  // 2026-12-21: the calling agent is trained with the same tabs, but only when
  // its own console names it — it is never offered beside the chat agents.
  const agents = useMemo(
    () => (calling && asked === calling.id ? [calling] : (list ?? [])),
    [list, calling, asked],
  );
  const agentId = agents.some((agent) => agent.id === asked)
    ? asked
    : ((agents.find((agent) => agent.isDefault) ?? agents[0])?.id ?? '');
  const setAgentId = useCallback(
    (id) =>
      setParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          next.set('agent', id);
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );
  return {
    agents,
    agentId,
    agent: agents.find((agent) => agent.id === agentId) ?? null,
    setAgentId,
    isPending: overview.isPending,
    error: overview.error,
    refetch: overview.refetch,
  };
}

export function useTrainedAnswers(agentId, filters = {}) {
  return useQuery({
    queryKey: answerKeys.list(agentId, filters),
    queryFn: ({ signal }) => api.get(base(agentId), { query: filters, signal }),
    select: (payload) => payload.data,
    enabled: Boolean(agentId),
    placeholderData: keepPreviousData,
  });
}

function useAnswerMutation(agentId, mutationFn) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: answerKeys.all(agentId) }),
  });
}

export const useCreateAnswer = (agentId) =>
  useAnswerMutation(agentId, (body) => api.post(base(agentId), body).then((r) => r.data));

export const useUpdateAnswer = (agentId) =>
  useAnswerMutation(agentId, ({ id, ...patch }) =>
    api.patch(`${base(agentId)}/${id}`, patch).then((r) => r.data),
  );

export const useDeleteAnswer = (agentId) =>
  useAnswerMutation(agentId, (id) => api.delete(`${base(agentId)}/${id}`).then((r) => r.data));

/** `{ ids, status }` or `{ allDrafts: true, status: 'PUBLISHED' }`. */
export const useSetAnswerStatus = (agentId) =>
  useAnswerMutation(agentId, (body) => api.post(`${base(agentId)}/status`, body).then((r) => r.data));

export const useBulkAnswers = (agentId) =>
  useAnswerMutation(agentId, (text) => api.post(`${base(agentId)}/bulk`, { text }).then((r) => r.data));

/** A .csv or .xlsx File, sent as its bytes. */
export const useImportAnswers = (agentId) =>
  useAnswerMutation(agentId, (file) =>
    api
      .post(`${base(agentId)}/import`, file, {
        binary: true,
        headers: { 'Content-Type': 'application/octet-stream' },
        query: { filename: file.name.slice(0, 150) },
      })
      .then((r) => r.data),
  );

export function useTestAnswer(agentId) {
  return useMutation({
    mutationFn: (question) => api.post(`${base(agentId)}/test`, { question }).then((r) => r.data),
  });
}

export function exportAnswers(agentId) {
  return downloadFile(
    `${base(agentId)}/export`,
    `trained-answers-${new Date().toISOString().slice(0, 10)}.csv`,
  );
}
