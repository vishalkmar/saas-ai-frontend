import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '../api-client.js';

export const tenantKeys = {
  all: ['tenant'],
  me: () => ['tenant', 'me'],
  overview: (days) => ['tenant', 'overview', days],
  team: () => ['tenant', 'team'],
  search: (q) => ['tenant', 'search', q],
};

/**
 * The workspace, its plan and its live usage — one request.
 *
 * Everything gated in the UI reads from here, so it is fetched once at the
 * shell and shared. `staleTime` is deliberately short: a plan change made by an
 * admin should reach the customer's open tab within a minute, because the first
 * thing they do after upgrading is look for the feature they just paid for.
 */
export function useWorkspace() {
  return useQuery({
    queryKey: tenantKeys.me(),
    queryFn: ({ signal }) => api.get('/tenant/me', { signal }),
    select: (payload) => payload.data,
    staleTime: 60_000,
  });
}

export function useTenantOverview(days = 30) {
  return useQuery({
    queryKey: tenantKeys.overview(days),
    queryFn: ({ signal }) => api.get('/tenant/overview', { query: { days }, signal }),
    select: (payload) => payload.data,
  });
}

export function useUpdateProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (patch) => api.patch('/tenant/profile', patch),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: tenantKeys.all }),
  });
}

export function useUpdateBranding() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (patch) => api.patch('/tenant/branding', patch),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: tenantKeys.all }),
  });
}

// --- team --------------------------------------------------------------------

export function useTeam() {
  return useQuery({
    queryKey: tenantKeys.team(),
    queryFn: ({ signal }) => api.get('/tenant/team', { signal }),
  });
}

export function useInviteMember() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body) => api.post('/tenant/team', body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: tenantKeys.all }),
  });
}

export function useChangeRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, role }) => api.patch(`/tenant/team/${id}/role`, { role }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: tenantKeys.all }),
  });
}

export function useRemoveMember() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.delete(`/tenant/team/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: tenantKeys.all }),
  });
}

export function useResendInvite() {
  return useMutation({
    mutationFn: (id) => api.post(`/tenant/team/${id}/resend-invite`, {}),
  });
}

// --- search ------------------------------------------------------------------

/**
 * Global search.
 *
 * Disabled below two characters rather than debounced to nothing: a one-letter
 * query matches almost everything and the server refuses it anyway, so not
 * asking is both faster and honest about the rule.
 */
export function useWorkspaceSearch(query) {
  const q = String(query ?? '').trim();

  return useQuery({
    queryKey: tenantKeys.search(q),
    queryFn: ({ signal }) => api.get('/tenant/search', { query: { q }, signal }),
    select: (payload) => payload.data,
    enabled: q.length >= 2,
    // Results for a query the user has already typed do not change while they
    // keep typing; keeping them avoids a flash of empty on every keystroke.
    placeholderData: (previous) => previous,
    staleTime: 30_000,
  });
}
