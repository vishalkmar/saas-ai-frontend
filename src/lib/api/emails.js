import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '../api-client.js';

export const emailKeys = {
  all: ['emails'],
  templates: () => ['emails', 'templates'],
  template: (key) => ['emails', 'templates', key],
  logs: (filters) => ['emails', 'logs', filters],
  health: () => ['emails', 'health'],
};

export function useEmailTemplates() {
  return useQuery({
    queryKey: emailKeys.templates(),
    queryFn: ({ signal }) => api.get('/admin/emails/templates', { signal }),
    select: (payload) => payload.data,
  });
}

export function useEmailTemplate(key) {
  return useQuery({
    queryKey: emailKeys.template(key),
    queryFn: ({ signal }) => api.get(`/admin/emails/templates/${key}`, { signal }),
    enabled: Boolean(key),
    select: (payload) => payload.data,
  });
}

export function useSaveEmailTemplate(key) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body) => api.put(`/admin/emails/templates/${key}`, body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: emailKeys.all }),
  });
}

export function useRevertEmailTemplate(key) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (reason) => api.post(`/admin/emails/templates/${key}/revert`, { reason }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: emailKeys.all }),
  });
}

/**
 * Preview, including unsaved edits.
 *
 * A mutation rather than a query because it is a POST carrying the draft body —
 * a template does not fit in a query string, and putting it there would write
 * every keystroke into the access log.
 */
export function usePreviewEmailTemplate(key) {
  return useMutation({
    mutationFn: (body) => api.post(`/admin/emails/templates/${key}/preview`, body),
    // `select` does not apply to mutations, so callers read `.data`.
  });
}

export function useEmailLogs(filters) {
  return useQuery({
    queryKey: emailKeys.logs(filters),
    queryFn: ({ signal }) => api.get('/admin/emails/logs', { query: filters, signal }),
    placeholderData: (previous) => previous,
  });
}

export function useEmailHealth() {
  return useQuery({
    queryKey: emailKeys.health(),
    queryFn: ({ signal }) => api.get('/admin/emails/health', { signal }),
    select: (payload) => payload.data,
    staleTime: 60_000,
  });
}
