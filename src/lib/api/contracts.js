import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '../api-client.js';

export const contractKeys = {
  all: ['contracts'],
  list: (filters) => ['contracts', 'list', filters ?? {}],
  detail: (id) => ['contracts', 'detail', id],
};

export const CONTRACT_STATUSES = [
  { key: 'DRAFT', label: 'Draft' },
  { key: 'SENT', label: 'Sent' },
  { key: 'VIEWED', label: 'Viewed' },
  { key: 'SIGNED', label: 'Signed' },
  { key: 'EXPIRED', label: 'Expired' },
  { key: 'CANCELLED', label: 'Cancelled' },
];

export function useContracts(filters) {
  return useQuery({
    queryKey: contractKeys.list(filters),
    queryFn: ({ signal }) => api.get('/admin/contracts', { query: filters, signal }),
  });
}

export function useContract(id) {
  return useQuery({
    queryKey: contractKeys.detail(id),
    queryFn: ({ signal }) => api.get(`/admin/contracts/${id}`, { signal }),
    enabled: Boolean(id),
    select: (payload) => payload.data,
  });
}

export function useContractTemplates() {
  return useQuery({
    queryKey: ['contracts', 'templates'],
    queryFn: ({ signal }) => api.get('/admin/contracts/templates', { signal }),
    select: (payload) => payload.data,
  });
}

export function useCreateContract() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body) => api.post('/admin/contracts', body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: contractKeys.all }),
  });
}

function contractAction(path) {
  return function useContractAction(id) {
    const queryClient = useQueryClient();
    return useMutation({
      mutationFn: (body = {}) => api.post(`/admin/contracts/${id}/${path}`, body),
      onSuccess() {
        queryClient.invalidateQueries({ queryKey: contractKeys.all });
        // A signature moves the lead to SIGNED, so the pipeline board behind
        // this screen is now stale too.
        queryClient.invalidateQueries({ queryKey: ['leads'] });
      },
    });
  };
}

export const useSendContract = contractAction('send');
export const useCancelContract = contractAction('cancel');

/** Opens the PDF in a new tab; the request needs an auth header a link cannot carry. */
export async function openContractPdf(id, number) {
  const blob = await api.get(`/admin/contracts/${id}/pdf`, { raw: true });
  const url = URL.createObjectURL(blob);

  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${number}.pdf`;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();

  // Revoked on a delay: revoking synchronously can cancel the download in
  // Firefox before it has read the blob.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
