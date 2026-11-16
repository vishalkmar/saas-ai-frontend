import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '../api-client.js';
import { downloadFile } from './billing.js';

/**
 * The Reports Generator (Phase 28).
 *
 * A report is generated in the background: `POST /reports/generate` answers
 * with a queued row, and the list is polled while anything is still queued or
 * running. Polling stops by itself once everything has finished — a screen left
 * open over lunch should not be asking the server every few seconds for nothing.
 */

export const reportKeys = {
  all: ['reports'],
  list: () => ['reports', 'list'],
};

const POLL_MS = 3000;

export const isPending = (report) => report.status === 'QUEUED' || report.status === 'RUNNING';

export function useReports() {
  return useQuery({
    queryKey: reportKeys.list(),
    queryFn: ({ signal }) => api.get('/reports', { signal }),
    refetchInterval: (query) => ((query.state.data?.data ?? []).some(isPending) ? POLL_MS : false),
  });
}

export function useGenerateReport() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (body) => api.post('/reports/generate', body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: reportKeys.all }),
  });
}

export function useRerunReport() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id) => api.post(`/reports/${id}/rerun`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: reportKeys.all }),
  });
}

export function useDeleteReport() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id) => api.delete(`/reports/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: reportKeys.all }),
  });
}

export const FORMAT_EXTENSIONS = { PDF: 'pdf', XLSX: 'xlsx', PPTX: 'pptx' };

/** Through the API client, so it carries the session and survives a token refresh. */
export function downloadReport(report) {
  const slug =
    String(report.title)
      .toLowerCase()
      .replace(/[^\w\s-]/g, '')
      .trim()
      .replace(/[\s_]+/g, '-')
      .slice(0, 60) || 'report';
  const day = String(report.createdAt).slice(0, 10);

  return downloadFile(`/reports/${report.id}/download`, `${slug}-${day}.${FORMAT_EXTENSIONS[report.format]}`);
}
