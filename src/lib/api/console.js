import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '../api-client.js';

/**
 * The admin console's own administration (Phase 36): staff, the audit log
 * and the system overview. Super Admin only — every other role gets a 403,
 * which the screens show as "this is for Super Admins" rather than as a
 * failure to retry.
 */

const keys = {
  staff: ['console', 'staff'],
  audit: (filters) => ['console', 'audit', filters],
  system: ['console', 'system'],
  jobs: ['console', 'jobs'],
  roles: ['console', 'roles'],
  role: (id) => ['console', 'roles', id],
  catalogue: ['console', 'roles', 'catalogue'],
  staffSessions: (id) => ['console', 'staff', id, 'sessions'],
  staffMember: (id) => ['console', 'staff', id],
};

export const ROLE_OPTIONS = [
  {
    value: 'SUPER_ADMIN',
    label: 'Super admin',
    description: 'Everything, including staff, settings and the audit log.',
  },
  { value: 'FINANCE_ADMIN', label: 'Finance admin', description: 'Plans, invoices, payments and revenue.' },
  {
    value: 'SUPPORT_AGENT',
    label: 'Support agent',
    description: 'Answers tickets and looks after customers.',
  },
  { value: 'SALES', label: 'Sales', description: 'Leads, contracts and customer accounts.' },
];

export const roleLabel = (role) => ROLE_OPTIONS.find((option) => option.value === role)?.label ?? role;

export function useStaff() {
  return useQuery({
    queryKey: keys.staff,
    queryFn: ({ signal }) => api.get('/admin/console/staff', { signal }),
    select: (payload) => payload.data,
  });
}

export function useInviteStaff() {
  const client = useQueryClient();
  return useMutation({
    // With `setup: 'password'` the answer carries `temporaryPassword`, once.
    mutationFn: (body) => api.post('/admin/console/staff', body).then((payload) => payload.data),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.staff }),
  });
}

export function useUpdateStaff() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...patch }) => api.patch(`/admin/console/staff/${id}`, patch),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.staff }),
  });
}

export function useResendStaffInvite() {
  return useMutation({ mutationFn: (id) => api.post(`/admin/console/staff/${id}/resend-invite`, {}) });
}

/** One person with `roles` and `access` (every permission and the roles granting it). Phase 40.4. */
/**
 * Phase 40.7: one person's exceptions to their roles, the whole set at once.
 * `{ id, allow: string[], deny: string[] }`.
 */
export function useSetStaffPermissions() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, allow, deny }) =>
      api.put(`/admin/console/staff/${id}/permissions`, { allow, deny }).then((payload) => payload.data),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.staff }),
  });
}

export function useStaffMember(id) {
  return useQuery({
    queryKey: keys.staffMember(id),
    queryFn: ({ signal }) => api.get(`/admin/console/staff/${id}`, { signal }),
    select: (payload) => payload.data,
    enabled: Boolean(id),
  });
}

/**
 * Turn off somebody's two-step sign-in (lost phone). Phase 40.4; since the
 * security phase it needs a code emailed to the *acting* admin (`emailCode`).
 */
export function useResetStaffTwoFactor() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, emailCode }) => api.post(`/admin/console/staff/${id}/2fa/reset`, { emailCode }),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.staff }),
  });
}

// --- credentials and sessions (Phase 40.3) ------------------------------------

/** `{ temporaryPassword }`, shown once. */
export function useResetStaffPassword() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id) =>
      api.post(`/admin/console/staff/${id}/reset-password`, {}).then((payload) => payload.data),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.staff }),
  });
}

export function useUnlockStaff() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.post(`/admin/console/staff/${id}/unlock`, {}),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.staff }),
  });
}

export function useStaffSessions(id) {
  return useQuery({
    queryKey: keys.staffSessions(id),
    queryFn: ({ signal }) => api.get(`/admin/console/staff/${id}/sessions`, { signal }),
    select: (payload) => payload.data,
    enabled: Boolean(id),
  });
}

/** `{ id, sessionId? }` — without a session id, every session ends. */
export function useRevokeStaffSessions() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, sessionId }) =>
      api.delete(`/admin/console/staff/${id}/sessions${sessionId ? `/${sessionId}` : ''}`),
    onSuccess: (_, { id }) => client.invalidateQueries({ queryKey: keys.staffSessions(id) }),
  });
}

/** Paged by cursor: each page's `nextBefore` fetches the next. */
export function useAuditLog(filters = {}) {
  return useInfiniteQuery({
    queryKey: keys.audit(filters),
    queryFn: ({ pageParam, signal }) =>
      api.get('/admin/console/audit', {
        query: { ...filters, ...(pageParam ? { before: pageParam } : {}) },
        signal,
      }),
    initialPageParam: null,
    getNextPageParam: (last) => last.nextBefore ?? undefined,
  });
}

export function useSystemOverview() {
  return useQuery({
    queryKey: keys.system,
    queryFn: ({ signal }) => api.get('/admin/console/system', { signal }),
    select: (payload) => payload.data,
    refetchInterval: 60_000,
  });
}

/** The scheduled jobs (Phase 8's endpoint) — what ran, when, and how it went. */
export function useJobs() {
  return useQuery({
    queryKey: keys.jobs,
    queryFn: ({ signal }) => api.get('/admin/subscriptions/jobs/list', { signal }),
    select: (payload) => payload.data,
    refetchInterval: 60_000,
  });
}

export function useRunJob() {
  const client = useQueryClient();
  return useMutation({
    // A preview unless `dryRun: false` is said out loud (the API defaults to a preview too).
    mutationFn: ({ name, dryRun = true }) =>
      api.post(`/admin/subscriptions/jobs/${encodeURIComponent(name)}/run`, { dryRun }),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.jobs }),
  });
}

/** A 403 from these endpoints means "not a Super Admin", not a failure. */
export const isForbidden = (error) => error?.status === 403;

/** The console home: what needs a person today, for this member of staff's role. */
export function useAdminToday() {
  return useQuery({
    queryKey: ['console', 'today'],
    queryFn: ({ signal }) => api.get('/admin/today', { signal }),
    select: (payload) => payload.data,
    refetchInterval: 60_000,
  });
}

// --- roles (Phase 40.2) ------------------------------------------------------

export function useAdminRoles({ enabled = true } = {}) {
  return useQuery({
    queryKey: keys.roles,
    queryFn: ({ signal }) => api.get('/admin/console/roles', { signal }),
    select: (payload) => payload.data,
    enabled,
  });
}

export function useAdminRole(id) {
  return useQuery({
    queryKey: keys.role(id),
    queryFn: ({ signal }) => api.get(`/admin/console/roles/${id}`, { signal }),
    select: (payload) => payload.data,
    enabled: Boolean(id),
  });
}

/** Every permission there is, grouped by screen. Never changes while the console is open. */
export function useRoleCatalogue() {
  return useQuery({
    queryKey: keys.catalogue,
    queryFn: ({ signal }) => api.get('/admin/console/roles/catalogue', { signal }),
    select: (payload) => payload.data,
    staleTime: Infinity,
  });
}

function useRoleMutation(mutationFn) {
  const client = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: keys.roles }),
        client.invalidateQueries({ queryKey: keys.staff }),
      ]),
  });
}

export function useCreateRole() {
  return useRoleMutation((body) => api.post('/admin/console/roles', body).then((payload) => payload.data));
}

export function useUpdateRole() {
  return useRoleMutation(({ id, ...patch }) =>
    api.patch(`/admin/console/roles/${id}`, patch).then((payload) => payload.data),
  );
}

export function useDeleteRole() {
  return useRoleMutation((id) => api.delete(`/admin/console/roles/${id}`));
}
