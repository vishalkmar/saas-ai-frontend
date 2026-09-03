import { useQuery } from '@tanstack/react-query';

import { api } from '../api-client.js';

/**
 * The docs portal's data (modules 27.01, 27.03).
 *
 * ## The reference is fetched, not bundled
 *
 * The endpoint reference is generated from the running server's own Zod
 * schemas and served at `/v1/openapi.json`. Fetching it at runtime rather than
 * building it into the bundle is what makes "the docs cannot be out of date"
 * true: a deployed API and its documentation are the same deployment, and a
 * reader is looking at the API in front of them rather than at whatever was
 * true when the frontend was last built.
 *
 * It needs no key — a developer reads the documentation before they have one.
 */

export function useOpenApi() {
  return useQuery({
    queryKey: ['docs', 'openapi'],
    queryFn: ({ signal }) => api.get('/openapi.json', { signal }),
    /*
     * It only changes when the server is redeployed, so there is no reason to
     * refetch it as somebody moves between doc pages.
     */
    staleTime: 10 * 60_000,
    gcTime: 30 * 60_000,
  });
}
