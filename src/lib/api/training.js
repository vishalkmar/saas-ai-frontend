import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api, getAccessToken } from '../api-client.js';

export const trainingKeys = {
  all: ['training'],
  config: () => ['training', 'config'],
  sources: (filters) => ['training', 'sources', filters ?? {}],
  jobs: (filters) => ['training', 'jobs', filters ?? {}],
  content: (id) => ['training', 'content', id],
};

/**
 * Uploads and the ingestion pipeline (Phase 13).
 *
 * ## Three steps, and the middle one does not go through `api`
 *
 * `apiRequest` JSON-serialises everything it is given, which is right for every
 * other call in this app and wrong for a 40MB PDF. The transfer itself uses
 * `XMLHttpRequest` — not because `fetch` cannot send a file, but because it
 * cannot report how far it has got, and an upload with no progress bar is one
 * the customer assumes has frozen.
 */

/** What the picker accepts, plus how much of the plan's storage is left. */
export function useUploadConfig() {
  return useQuery({
    queryKey: trainingKeys.config(),
    queryFn: ({ signal }) => api.get('/tenant/uploads/config', { signal }),
    select: (payload) => payload.data,
    staleTime: 30_000,
  });
}

export function useDataSources(filters = {}) {
  return useQuery({
    queryKey: trainingKeys.sources(filters),
    queryFn: ({ signal }) => api.get('/tenant/data-sources', { query: filters, signal }),
  });
}

/**
 * The ingestion queue.
 *
 * Polls while anything is moving and stops when nothing is — a table that
 * refetches every three seconds forever is a table that keeps a laptop awake
 * and a database busy for no one's benefit.
 */
export function useIngestionJobs(filters = {}) {
  return useQuery({
    queryKey: trainingKeys.jobs(filters),
    queryFn: ({ signal }) => api.get('/tenant/ingestion-jobs', { query: filters, signal }),
    refetchInterval: (query) => (query.state.data?.summary?.active > 0 ? 3_000 : false),
  });
}

export function useRetryJob() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.post(`/tenant/ingestion-jobs/${id}/retry`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: trainingKeys.all }),
  });
}

/**
 * What a document was actually read as — the passages, and the transcript
 * behind them.
 *
 * Fetched only when a screen asks for it: a large document's passages are
 * hundreds of kilobytes nobody needs on a list page.
 */
export function useSourceContent(id) {
  return useQuery({
    queryKey: trainingKeys.content(id),
    queryFn: ({ signal }) => api.get(`/tenant/data-sources/${id}/content`, { signal }),
    select: (payload) => payload.data,
    enabled: Boolean(id),
  });
}

/** Correct a machine-generated transcript (module 15.06). */
export function useReviseTranscript(id) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (text) => api.patch(`/tenant/data-sources/${id}/transcript`, { text }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: trainingKeys.all }),
  });
}

/** Add a website as a source (module 16.01). */
export function useAddWebsite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body) => api.post('/tenant/websites', body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: trainingKeys.all }),
  });
}

/** Paste markup the crawler cannot reach (module 16.05). */
export function useAddHtml() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body) => api.post('/tenant/html', body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: trainingKeys.all }),
  });
}

export function useRecrawl() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.post(`/tenant/data-sources/${id}/recrawl`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: trainingKeys.all }),
  });
}

/** Turn scheduled re-crawling on or off (module 16.04). */
export function useSetRefresh(id) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (refreshInterval) => api.patch(`/tenant/data-sources/${id}/refresh`, { refreshInterval }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: trainingKeys.all }),
  });
}

export function useDeleteSource() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.delete(`/tenant/data-sources/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: trainingKeys.all }),
  });
}

/**
 * Run one file all the way through: sign → transfer → confirm.
 *
 * @param {object} params
 * @param {File} params.file
 * @param {string} params.agentId
 * @param {(percent: number) => void} [params.onProgress]
 * @param {AbortSignal} [params.signal]
 */
export async function uploadFile({ file, agentId, onProgress, signal }) {
  const prepared = (
    await api.post('/tenant/uploads', {
      agentId,
      filename: file.name,
      sizeBytes: file.size,
      mimeType: file.type || undefined,
    })
  ).data;

  /*
   * Nothing is cleaned up if the transfer fails.
   *
   * The pending row stays, so a customer whose upload broke sees it in the
   * list with a reason rather than finding that nothing ever happened — "did
   * it even try?" is the worst question a file uploader can leave somebody
   * asking. The server discards the blob if one arrived.
   */
  if (prepared.strategy === 'cloudinary') {
    await transferToCloudinary(prepared, file, onProgress, signal);
    const confirmed = await api.post(`/tenant/uploads/${prepared.dataSourceId}/complete`);
    return confirmed.data;
  }

  // Development path: the file comes to our own API, which stores it and
  // confirms in the same request.
  const sent = await transferDirect(prepared, file, onProgress, signal);
  return sent.data;
}

function transferToCloudinary(prepared, file, onProgress, signal) {
  const form = new FormData();
  for (const [key, value] of Object.entries(prepared.params)) form.append(key, String(value));
  // Last: Cloudinary reads the fields in order, and the file must follow the
  // signature it is signed by.
  form.append('file', file);

  return sendWithProgress(prepared.uploadUrl, form, { onProgress, signal });
}

function transferDirect(prepared, file, onProgress, signal) {
  return sendWithProgress(prepared.uploadUrl, file, {
    onProgress,
    signal,
    headers: {
      'Content-Type': file.type || 'application/octet-stream',
      Authorization: `Bearer ${getAccessToken()}`,
    },
    withCredentials: true,
    parseJson: true,
  });
}

/**
 * One `XMLHttpRequest`, wrapped so the rest of the app never sees one.
 *
 * The abort path matters more than it looks: a customer who navigates away
 * mid-upload should stop the transfer, not have the browser hold a socket open
 * pushing 40MB nobody is waiting for.
 */
function sendWithProgress(url, body, { onProgress, signal, headers = {}, withCredentials, parseJson }) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url, true);
    xhr.withCredentials = Boolean(withCredentials);

    for (const [name, value] of Object.entries(headers)) xhr.setRequestHeader(name, value);

    xhr.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100));
    });

    const onAbort = () => xhr.abort();
    signal?.addEventListener('abort', onAbort);

    const cleanup = () => signal?.removeEventListener('abort', onAbort);

    xhr.addEventListener('load', () => {
      cleanup();
      if (xhr.status >= 200 && xhr.status < 300) {
        if (!parseJson) return resolve(safeJson(xhr.responseText));
        return resolve(safeJson(xhr.responseText) ?? {});
      }
      const payload = safeJson(xhr.responseText);
      reject(
        new Error(
          payload?.error?.message ??
            payload?.error ??
            `The upload was rejected (${xhr.status}). Please try again.`,
        ),
      );
    });

    xhr.addEventListener('error', () => {
      cleanup();
      reject(new Error('The upload could not reach the server. Check your connection.'));
    });

    xhr.addEventListener('abort', () => {
      cleanup();
      reject(Object.assign(new Error('Upload cancelled.'), { cancelled: true }));
    });

    xhr.send(body);
  });
}

function safeJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
