import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '../api-client.js';

export const tenantKeys = {
  all: ['tenant'],
  me: () => ['tenant', 'me'],
  overview: (days) => ['tenant', 'overview', days],
  team: () => ['tenant', 'team'],
  roles: () => ['tenant', 'roles'],
  role: (id) => ['tenant', 'roles', id],
  catalogue: ['tenant-catalogue'],
  access: (id) => ['tenant', 'team', id, 'access'],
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

// --- roles (Phase 40.6) -------------------------------------------------------

/** The workspace's roles: the three built-in ones and its own, with who holds each. */
export function useTenantRoles() {
  return useQuery({
    queryKey: tenantKeys.roles(),
    queryFn: ({ signal }) => api.get('/tenant/roles', { signal }),
    select: (payload) => payload.data,
  });
}

export function useTenantRole(id) {
  return useQuery({
    queryKey: tenantKeys.role(id),
    queryFn: ({ signal }) => api.get(`/tenant/roles/${id}`, { signal }),
    select: (payload) => payload.data,
    enabled: Boolean(id),
  });
}

/** Every workspace permission, by screen. Fixed while the dashboard is open. */
export function useTenantCatalogue() {
  return useQuery({
    queryKey: tenantKeys.catalogue,
    queryFn: ({ signal }) => api.get('/tenant/roles/catalogue', { signal }),
    select: (payload) => payload.data,
    staleTime: Infinity,
  });
}

function useTenantRoleMutation(mutationFn) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    // Roles change what the team list and every role page say.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: tenantKeys.all }),
  });
}

export function useCreateTenantRole() {
  return useTenantRoleMutation((body) => api.post('/tenant/roles', body).then((payload) => payload.data));
}

export function useUpdateTenantRole() {
  return useTenantRoleMutation(({ id, ...patch }) =>
    api.patch(`/tenant/roles/${id}`, patch).then((payload) => payload.data),
  );
}

export function useDeleteTenantRole() {
  return useTenantRoleMutation((id) => api.delete(`/tenant/roles/${id}`));
}

/** What one member can do, permission by permission, and from which role. */
export function useMemberAccess(id) {
  return useQuery({
    queryKey: tenantKeys.access(id),
    queryFn: ({ signal }) => api.get(`/tenant/team/${id}/access`, { signal }),
    select: (payload) => payload.data,
    enabled: Boolean(id),
  });
}

/** Phase 40.8: one member's exceptions to their role, the whole set at once. */
export function useSetMemberPermissions() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, allow, deny }) =>
      api.put(`/tenant/team/${id}/permissions`, { allow, deny }).then((payload) => payload.data),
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
