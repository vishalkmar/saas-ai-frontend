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

// --- The customer's own database (Phase 24) -----------------------------------

export function useDatabaseStatus() {
  return useQuery({
    queryKey: ['integrations', 'database'],
    queryFn: ({ signal }) => api.get('/tenant/database/status', { signal }),
    select: (payload) => payload.data,
  });
}

/**
 * Every table the connected account can see.
 *
 * Only fetched once a connection exists — asking otherwise is a guaranteed 404
 * and an error banner on a screen where nothing is wrong yet.
 */
export function useDatabaseSchema(enabled) {
  return useQuery({
    queryKey: ['integrations', 'database', 'schema'],
    queryFn: ({ signal }) => api.get('/tenant/database/schema', { signal }),
    select: (payload) => payload.data,
    enabled: Boolean(enabled),
    staleTime: 60_000,
  });
}

export function useShareTables() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (allowedTables) => api.put('/tenant/database/tables', { allowedTables }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: integrationKeys.all }),
  });
}

/** What the agent has read, and what was refused. */
export function useQueryLog(enabled) {
  return useQuery({
    queryKey: ['integrations', 'database', 'queries'],
    queryFn: ({ signal }) => api.get('/tenant/database/queries', { signal }),
    select: (payload) => payload.data,
    enabled: Boolean(enabled),
    refetchInterval: 30_000,
  });
}

/**
 * Try a question and see the SQL it produces.
 *
 * A mutation: it costs a model call and runs a query against the customer's
 * database, so it must not re-run because a window regained focus.
 */
export function useTryQuestion() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (question) => api.post('/tenant/database/try', { question }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['integrations', 'database'] }),
  });
}

// =============================================================================
// The website widget (module 25.06)

/**
 * The widget's settings, including its public key.
 *
 * Unlike every other credential here, this one *is* returned. A widget key
 * lives in the page source of the customer's own website, so it is public by
 * design and authorises nothing on its own — the domain lock does that work.
 * Hiding it would only mean a customer who loses their snippet has to re-issue
 * the key and re-edit their site for no gain.
 */
export function useWidgetSettings() {
  return useQuery({
    queryKey: ['integrations', 'widget'],
    queryFn: ({ signal }) => api.get('/tenant/widget', { signal }),
    select: (payload) => payload.data,
  });
}

export function useConfigureWidget() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (body) => api.put('/tenant/widget', body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: integrationKeys.all }),
  });
}

export function useDisableWidget() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => api.delete('/tenant/widget'),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: integrationKeys.all }),
  });
}
