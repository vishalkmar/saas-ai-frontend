import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '../api-client.js';

/**
 * Outgoing webhooks (the Phase 11 API, given a screen in the Integrations
 * hub). Owners and developers only — the API answers 403 to anyone else.
 *
 * The signing secret is returned once, on create and on rotate, and never
 * again: the screen shows it at that moment and nowhere else.
 */

const keys = { all: ['webhooks'], events: ['webhooks', 'events'] };

export function useWebhookEndpoints() {
  return useQuery({
    queryKey: keys.all,
    queryFn: ({ signal }) => api.get('/webhooks', { signal }),
    select: (payload) => payload.data,
  });
}

export function useWebhookEvents() {
  return useQuery({
    queryKey: keys.events,
    queryFn: ({ signal }) => api.get('/webhooks/events', { signal }),
    select: (payload) => payload.data,
    staleTime: 10 * 60_000,
  });
}

const invalidating = (fn) =>
  function useWebhookMutation() {
    const client = useQueryClient();
    return useMutation({ mutationFn: fn, onSuccess: () => client.invalidateQueries({ queryKey: keys.all }) });
  };

export const useCreateWebhook = invalidating((body) => api.post('/webhooks', body));
export const useUpdateWebhook = invalidating(({ id, ...patch }) => api.patch(`/webhooks/${id}`, patch));
export const useDeleteWebhook = invalidating((id) => api.delete(`/webhooks/${id}`));
export const useRotateWebhookSecret = invalidating((id) => api.post(`/webhooks/${id}/rotate-secret`, {}));
export const useTestWebhook = invalidating((id) => api.post(`/webhooks/${id}/test`, {}));
