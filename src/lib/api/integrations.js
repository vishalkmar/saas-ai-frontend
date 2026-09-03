import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '../api-client.js';

/**
 * The customer's connections to other systems (Phase 22).
 *
 * ## A secret is write-only, everywhere
 *
 * No read here ever returns a token — the server reports a field as *set* and
 * nothing more. So the forms below are built to send a secret and never to
 * receive one back: an input left blank means "leave what is stored alone",
 * which is also what lets somebody change a phone number without finding their
 * access token again.
 */

export const integrationKeys = {
  all: ['integrations'],
  list: () => ['integrations', 'list'],
  catalog: () => ['integrations', 'catalog'],
  whatsapp: () => ['integrations', 'whatsapp'],
};

export function useIntegrations() {
  return useQuery({
    queryKey: integrationKeys.list(),
    queryFn: ({ signal }) => api.get('/tenant/integrations', { signal }),
    select: (payload) => payload.data,
  });
}

/** What can be connected, and which fields each one needs. */
export function useIntegrationCatalog() {
  return useQuery({
    queryKey: integrationKeys.catalog(),
    queryFn: ({ signal }) => api.get('/tenant/integrations/catalog', { signal }),
    select: (payload) => payload.data,
    staleTime: Infinity,
  });
}

export function useWhatsappStatus() {
  return useQuery({
    queryKey: integrationKeys.whatsapp(),
    queryFn: ({ signal }) => api.get('/tenant/whatsapp/status', { signal }),
    select: (payload) => payload.data,
  });
}

export function useConnectIntegration() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (body) => api.post('/tenant/integrations', body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: integrationKeys.all }),
  });
}

/**
 * Ask the other end whether it still works.
 *
 * A mutation rather than a query: it calls Meta, and it must not re-run because
 * a window regained focus.
 */
export function useCheckIntegration() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id) => api.post(`/tenant/integrations/${id}/check`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: integrationKeys.all }),
  });
}

export function useDisconnectIntegration() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id) => api.delete(`/tenant/integrations/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: integrationKeys.all }),
  });
}

/** The setup screen's test send. */
export function useWhatsappTest() {
  return useMutation({
    mutationFn: (body) => api.post('/tenant/whatsapp/test', body),
  });
}

/** An approved template — the only thing allowed outside the 24-hour window. */
export function useWhatsappTemplate() {
  return useMutation({
    mutationFn: (body) => api.post('/tenant/whatsapp/template', body),
  });
}

// --- Email (Phase 23) ---------------------------------------------------------

export function useEmailStatus() {
  return useQuery({
    queryKey: ['integrations', 'email'],
    queryFn: ({ signal }) => api.get('/tenant/email/status', { signal }),
    select: (payload) => payload.data,
  });
}

/**
 * Replies waiting for somebody to look at them.
 *
 * Polled while the tab is open, because a draft is work sitting in a queue and
 * a screen that only updates on reload is one people stop trusting.
 */
export function useEmailDrafts() {
  return useQuery({
    queryKey: ['integrations', 'email', 'drafts'],
    queryFn: ({ signal }) => api.get('/tenant/email/drafts', { signal }),
    select: (payload) => payload.data,
    refetchInterval: 30_000,
  });
}

export function useEmailSettings() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (body) => api.patch('/tenant/email/settings', body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: integrationKeys.all }),
  });
}

export function useSendDraft() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, text }) => api.post(`/tenant/email/drafts/${id}/send`, { text }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: integrationKeys.all }),
  });
}

/** Read the mailbox now, rather than waiting for the next scheduled poll. */
export function usePollMailbox() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => api.post('/tenant/email/poll'),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: integrationKeys.all }),
  });
}
