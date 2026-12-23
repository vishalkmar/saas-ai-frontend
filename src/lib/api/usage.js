import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '../api-client.js';

/**
 * Usage and AI cost (Phase 29).
 *
 * The tenant screen reads usage against the plan; the Admin monitor reads cost
 * against revenue. They are separate endpoints on purpose — the tenant one
 * never carries the platform's cost.
 */

export const usageKeys = {
  mine: ['usage', 'mine'],
  platform: (days) => ['usage', 'platform', days],
  tenant: (id, days) => ['usage', 'tenant', id, days],
};

export function useMyUsage() {
  return useQuery({
    queryKey: usageKeys.mine,
    queryFn: ({ signal }) => api.get('/tenant/usage', { signal }),
    select: (payload) => payload.data,
    // Counted live; a minute is fresh enough for a usage bar.
    staleTime: 60_000,
  });
}

export function usePlatformUsage({ days = 30 } = {}) {
  return useQuery({
    queryKey: usageKeys.platform(days),
    queryFn: ({ signal }) => api.get('/admin/usage', { query: { days }, signal }),
    select: (payload) => payload.data,
    // Built from the hourly rollup; refetching on every focus changes nothing.
    staleTime: 5 * 60_000,
  });
}

export function useTenantCost(tenantId, { days = 30 } = {}) {
  return useQuery({
    queryKey: usageKeys.tenant(tenantId, days),
    queryFn: ({ signal }) => api.get(`/admin/usage/tenants/${tenantId}`, { query: { days }, signal }),
    select: (payload) => payload.data,
    enabled: Boolean(tenantId),
    staleTime: 5 * 60_000,
  });
}

// --- Phase 48.4+: limits, and buying a plan ----------------------------------

/** Every limit with what is used against it (`GET /tenant/usage/entitlements`). */
export function useEntitlements() {
  return useQuery({
    queryKey: ['usage', 'entitlements'],
    queryFn: ({ signal }) => api.get('/tenant/usage/entitlements', { signal }),
    select: (payload) => payload.data,
    staleTime: 30_000,
  });
}

/** The hub's overview (`GET /tenant/usage/overview`), Phase 48.9. */
export function useUsageOverview() {
  return useQuery({
    queryKey: ['usage', 'overview'],
    queryFn: ({ signal }) => api.get('/tenant/usage/overview', { signal }),
    select: (payload) => payload.data,
    staleTime: 30_000,
  });
}

/** Phase 48.10: the storage dashboard (`GET /tenant/usage/storage`). */
export function useStorage({ agentId, days = 30 } = {}) {
  return useQuery({
    queryKey: ['usage', 'storage', agentId ?? 'all', days],
    queryFn: ({ signal }) => api.get('/tenant/usage/storage', { query: { ...(agentId ? { agentId } : {}), days }, signal }),
    select: (payload) => payload.data,
    staleTime: 30_000,
  });
}

/** Phase 48.11: the usage explorer. */
export function useUsageExplorer(query) {
  return useQuery({
    queryKey: ['usage', 'explore', query],
    queryFn: ({ signal }) => api.get('/tenant/usage/explore', { query, signal }),
    select: (payload) => payload.data,
    staleTime: 30_000,
    placeholderData: (previous) => previous,
  });
}

/** Phase 48.12: every agent's usage, one agent's, and the activity log. */
export function useAgentsUsage() {
  return useQuery({
    queryKey: ['usage', 'agents'],
    queryFn: ({ signal }) => api.get('/tenant/usage/agents', { signal }),
    select: (payload) => payload.data,
    staleTime: 30_000,
  });
}

export function useAgentUsage(id) {
  return useQuery({
    queryKey: ['usage', 'agents', id],
    queryFn: ({ signal }) => api.get(`/tenant/usage/agents/${id}`, { signal }),
    select: (payload) => payload.data,
    enabled: Boolean(id),
    staleTime: 30_000,
  });
}

export function useUsageActivity(filters) {
  return useInfiniteQuery({
    queryKey: ['usage', 'activity', filters],
    queryFn: ({ signal, pageParam }) =>
      api.get('/tenant/usage/activity', { query: { ...filters, ...(pageParam ? { cursor: pageParam } : {}) }, signal }),
    initialPageParam: null,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}

/** Phase 48.13: API usage. */
export function useApiUsage() {
  return useQuery({
    queryKey: ['usage', 'api'],
    queryFn: ({ signal }) => api.get('/tenant/usage/api', { signal }),
    select: (payload) => payload.data,
    staleTime: 15_000,
  });
}

/** Phase 48.14: alarms and budgets. */
export function useAlarms() {
  return useQuery({
    queryKey: ['usage', 'alarms'],
    queryFn: ({ signal }) => api.get('/tenant/usage/alarms', { signal }),
    select: (payload) => payload.data,
  });
}

export function useSaveAlarm() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }) => (id ? api.patch(`/tenant/usage/alarms/${id}`, body) : api.post('/tenant/usage/alarms', body)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['usage', 'alarms'] }),
  });
}

export function useDeleteAlarm() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.delete(`/tenant/usage/alarms/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['usage', 'alarms'] }),
  });
}

export function useAlarmPreview(body, enabled) {
  return useQuery({
    queryKey: ['usage', 'alarm-preview', body],
    queryFn: ({ signal }) => api.post('/tenant/usage/alarms/preview', body, { signal }),
    select: (payload) => payload.data,
    enabled,
  });
}

/** Phase 48.16: asking for a higher limit. */
export function useQuotaRequests() {
  return useQuery({
    queryKey: ['usage', 'requests'],
    queryFn: ({ signal }) => api.get('/tenant/usage/requests', { signal }),
    select: (payload) => payload.data,
  });
}

export function useRequestMore() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body) => api.post('/tenant/usage/requests', body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['usage', 'requests'] }),
  });
}

export function useCancelRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.post(`/tenant/usage/requests/${id}/cancel`, {}),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['usage', 'requests'] }),
  });
}
