import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '../api-client.js';

/**
 * Lead pipeline data access.
 *
 * Query keys are structured (`['leads', 'pipeline', filters]`) so a mutation
 * can invalidate a whole branch — `['leads']` refreshes the board, the list and
 * any open detail view at once, which is what you want after a stage change
 * that could belong to any of them.
 */

export const leadKeys = {
  all: ['leads'],
  pipeline: (filters) => ['leads', 'pipeline', filters ?? {}],
  list: (filters) => ['leads', 'list', filters ?? {}],
  detail: (id) => ['leads', 'detail', id],
};

export const STAGES = [
  { key: 'NEW', label: 'New' },
  { key: 'CONTACTED', label: 'Contacted' },
  { key: 'CONTRACT_SENT', label: 'Contract sent' },
  { key: 'SIGNED', label: 'Signed' },
  { key: 'ACTIVATED', label: 'Activated' },
  { key: 'LOST', label: 'Lost' },
];

/**
 * Mirrors STAGE_TRANSITIONS in backend/src/services/lead.service.js.
 *
 * Duplicated deliberately, and the duplication is safe because the server is
 * the authority: this only decides which options a dropdown offers, so the
 * worst case if it drifts is an option that returns a clear 409.
 */
export const ALLOWED_TRANSITIONS = {
  NEW: ['CONTACTED', 'LOST'],
  CONTACTED: ['CONTRACT_SENT', 'NEW', 'LOST'],
  CONTRACT_SENT: ['SIGNED', 'CONTACTED', 'LOST'],
  SIGNED: ['CONTRACT_SENT', 'LOST'],
  ACTIVATED: [],
  LOST: ['NEW', 'CONTACTED'],
};

export function usePipeline(filters) {
  return useQuery({
    queryKey: leadKeys.pipeline(filters),
    queryFn: ({ signal }) => api.get('/admin/leads/pipeline', { query: filters, signal }),
  });
}

export function useLeads(filters) {
  return useQuery({
    queryKey: leadKeys.list(filters),
    queryFn: ({ signal }) => api.get('/admin/leads', { query: filters, signal }),
  });
}

export function useLead(id) {
  return useQuery({
    queryKey: leadKeys.detail(id),
    queryFn: ({ signal }) => api.get(`/admin/leads/${id}`, { signal }),
    enabled: Boolean(id),
    select: (payload) => payload.data,
  });
}

export function useUpdateStage() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, stage, reason }) => api.patch(`/admin/leads/${id}/stage`, { stage, reason }),

    /**
     * Optimistic update, because a Kanban card that snaps back to its old
     * column for half a second while the request flies reads as a broken drag.
     * `onError` restores the exact previous snapshot rather than guessing.
     */
    async onMutate({ id, stage }) {
      await queryClient.cancelQueries({ queryKey: leadKeys.all });
      const previous = queryClient.getQueriesData({ queryKey: ['leads', 'pipeline'] });

      queryClient.setQueriesData({ queryKey: ['leads', 'pipeline'] }, (old) => {
        if (!old?.columns) return old;

        const columns = Object.fromEntries(
          Object.entries(old.columns).map(([key, rows]) => [key, rows.filter((l) => l.id !== id)]),
        );
        const moved = Object.values(old.columns)
          .flat()
          .find((l) => l.id === id);
        if (moved) columns[stage] = [{ ...moved, stage }, ...(columns[stage] ?? [])];

        return {
          columns,
          counts: Object.fromEntries(Object.entries(columns).map(([k, v]) => [k, v.length])),
        };
      });

      return { previous };
    },

    onError(_error, _variables, context) {
      for (const [key, data] of context?.previous ?? []) {
        queryClient.setQueryData(key, data);
      }
    },

    onSettled() {
      queryClient.invalidateQueries({ queryKey: leadKeys.all });
    },
  });
}

export function useAddNote(leadId) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (body) => api.post(`/admin/leads/${leadId}/notes`, { body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: leadKeys.detail(leadId) }),
  });
}

export function useUpdateLead(leadId) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (patch) => api.patch(`/admin/leads/${leadId}`, patch),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: leadKeys.all }),
  });
}

export function useConvertLead(leadId) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (overrides = {}) => api.post(`/admin/leads/${leadId}/convert`, overrides),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: leadKeys.all }),
  });
}

/**
 * CSV download.
 *
 * Done through `fetch` rather than by pointing the browser at the URL, because
 * the endpoint needs an `Authorization` header that a plain navigation cannot
 * carry — and putting the token in a query string would leak it into logs.
 */
export async function downloadLeadsCsv(filters = {}) {
  const params = new URLSearchParams(Object.entries(filters).filter(([, v]) => v !== undefined && v !== ''));

  const blob = await api.get(`/admin/leads/export?${params}`, { raw: true });
  const url = URL.createObjectURL(blob);

  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `leads-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
