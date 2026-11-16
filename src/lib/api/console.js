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
    mutationFn: (body) => api.post('/admin/console/staff', body),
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
