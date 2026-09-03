import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '../api-client.js';

/**
 * API keys and the SDK screen (module 26.07).
 *
 * ## The plaintext key exists for exactly one render
 *
 * The server returns it once, on creation, and never again — only a hash is
 * stored. So it is deliberately **not** put in the query cache: cached data is
 * re-read, persisted by devtools, and kept alive long after the dialog that
 * needed it has closed. It is handed to the component that asked for it and
 * lives in that component's state until it unmounts.
 */

export const apiKeyKeys = {
  all: ['api-keys'],
  list: () => ['api-keys', 'list'],
};

export function useApiKeys() {
  return useQuery({
    queryKey: apiKeyKeys.list(),
    queryFn: ({ signal }) => api.get('/api-keys', { signal }),
    select: (payload) => payload.data,
  });
}

/**
 * Issue a key.
 *
 * Resolves with the whole response, plaintext included. The caller shows it
 * once and then forgets it — see the note above about why it is not cached.
 */
export function useCreateApiKey() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (body) => api.post('/api-keys', body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: apiKeyKeys.all }),
  });
}

export function useRevokeApiKey() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id) => api.delete(`/api-keys/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: apiKeyKeys.all }),
  });
}
