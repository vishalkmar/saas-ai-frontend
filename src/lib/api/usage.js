import { useQuery } from '@tanstack/react-query';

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
