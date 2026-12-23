import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '../api-client.js';

/**
 * Buying a plan (Phase 48.8). The server works out the amount; the client sends
 * a plan and a cycle, then opens Cashfree's hosted page it is given.
 */
export function useStartCheckout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ planId, billingCycle }) => api.post('/billing/checkout', { planId, billingCycle }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['usage'] }),
  });
}

/** Polled by the return page until the payment is confirmed or the checkout closes. */
export function useCheckout(id) {
  return useQuery({
    queryKey: ['checkout', id],
    queryFn: ({ signal }) => api.get(`/billing/checkout/${id}`, { signal }),
    select: (payload) => payload.data,
    enabled: Boolean(id),
    refetchInterval: (query) => (query.state.data?.data?.status === 'OPEN' ? 2000 : false),
  });
}

/** Phase 48.15: add-ons a workspace can buy, and the ones it has. */
export function useWorkspaceAddOns() {
  return useQuery({
    queryKey: ['usage', 'add-ons'],
    queryFn: ({ signal }) => api.get('/billing/add-ons', { signal }),
    select: (payload) => payload.data,
  });
}

export function useBuyAddOn() {
  return useMutation({ mutationFn: ({ addOnId, quantity }) => api.post('/billing/add-ons/checkout', { addOnId, quantity }) });
}

export function useCancelAddOn() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.post(`/billing/add-ons/${id}/cancel`, {}),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['usage'] }),
  });
}
