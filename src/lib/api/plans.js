import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '../api-client.js';

export const planKeys = {
  all: ['plans'],
  admin: () => ['plans', 'admin'],
  detail: (id) => ['plans', 'detail', id],
  registry: () => ['plans', 'registry'],
  publicTable: () => ['plans', 'public'],
};

/**
 * The flag and quota registry, served by the API.
 *
 * Fetched rather than hardcoded so that adding a flag to
 * `backend/src/config/feature-flags.js` makes it appear in the toggle grid with
 * no frontend change — and so the two can never disagree about which flags
 * exist.
 */
export function useFeatureRegistry() {
  return useQuery({
    queryKey: planKeys.registry(),
    queryFn: ({ signal }) => api.get('/admin/plans/registry', { signal }),
    // The registry only changes when the backend deploys.
    staleTime: 10 * 60_000,
  });
}

export function useAdminPlans({ includeInactive = false } = {}) {
  return useQuery({
    queryKey: [...planKeys.admin(), { includeInactive }],
    queryFn: ({ signal }) =>
      api.get('/admin/plans', { query: { includeInactive: String(includeInactive) }, signal }),
    select: (payload) => payload.data,
  });
}

export function usePlan(id) {
  return useQuery({
    queryKey: planKeys.detail(id),
    queryFn: ({ signal }) => api.get(`/admin/plans/${id}`, { signal }),
    enabled: Boolean(id),
    select: (payload) => payload.data,
  });
}

/** The public pricing table — same source the marketing site uses. */
export function usePricingTable() {
  return useQuery({
    queryKey: planKeys.publicTable(),
    queryFn: ({ signal }) => api.get('/plans', { signal }),
    staleTime: 60_000,
  });
}

export function useCashfreeStatus() {
  return useQuery({
    queryKey: ['plans', 'cashfree-status'],
    queryFn: ({ signal }) => api.get('/admin/plans/cashfree-status', { signal }),
    retry: false,
  });
}

export function useCreatePlan() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body) => api.post('/admin/plans', body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: planKeys.all }),
  });
}

export function useUpdatePlan(id) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (patch) => api.patch(`/admin/plans/${id}`, patch),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: planKeys.all }),
  });
}

/**
 * Pricing, quotas and features are saved together because they are one
 * decision — and because splitting them would produce two plan versions for
 * what the admin experienced as a single edit.
 */
export function useUpdatePlanPricing(id) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (changes) => api.patch(`/admin/plans/${id}/pricing`, changes),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: planKeys.all }),
  });
}

export function useArchivePlan(id) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (reason) => api.delete(`/admin/plans/${id}`, { body: { reason } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: planKeys.all }),
  });
}

// --- Phase 48.6: add-ons -----------------------------------------------------

export function useAddOns() {
  return useQuery({
    queryKey: ['plans', 'add-ons'],
    queryFn: ({ signal }) => api.get('/admin/add-ons', { signal }),
    select: (payload) => payload.data,
  });
}

export function useCreateAddOn() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body) => api.post('/admin/add-ons', body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['plans', 'add-ons'] }),
  });
}

export function useUpdateAddOn() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...patch }) => api.patch(`/admin/add-ons/${id}`, patch),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['plans', 'add-ons'] }),
  });
}
