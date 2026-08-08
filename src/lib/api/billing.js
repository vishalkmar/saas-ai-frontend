import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api, apiRequest } from '../api-client.js';

export const billingKeys = {
  all: ['billing'],
  myInvoices: () => ['billing', 'my-invoices'],
  mySubscription: () => ['billing', 'my-subscription'],
  adminInvoices: (filters) => ['billing', 'admin-invoices', filters],
  revenue: (params) => ['billing', 'revenue', params],
};

// -----------------------------------------------------------------------------
// Tenant-facing (module 9.02)
// -----------------------------------------------------------------------------

export function useMyInvoices() {
  return useQuery({
    queryKey: billingKeys.myInvoices(),
    queryFn: ({ signal }) => api.get('/billing/invoices', { signal }),
  });
}

export function useMySubscription() {
  return useQuery({
    queryKey: billingKeys.mySubscription(),
    queryFn: ({ signal }) => api.get('/billing/subscription', { signal }),
    select: (payload) => payload.data,
    // A missing subscription is a real answer for a workspace that has not been
    // activated yet, not a failure worth retrying.
    retry: false,
  });
}

export function usePayInvoice() {
  return useMutation({
    mutationFn: (id) => api.post(`/billing/invoices/${id}/pay`),
  });
}

// -----------------------------------------------------------------------------
// Admin (module 9.03)
// -----------------------------------------------------------------------------

export function useAdminInvoices(filters) {
  return useQuery({
    queryKey: billingKeys.adminInvoices(filters),
    queryFn: ({ signal }) => api.get('/admin/billing/invoices', { query: filters, signal }),
    // Keeps the previous page on screen while the next one loads, so paging
    // does not flash an empty table.
    placeholderData: (previous) => previous,
  });
}

export function useRecordManualPayment(id) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body) => api.post(`/admin/billing/invoices/${id}/manual-payment`, body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: billingKeys.all }),
  });
}

export function useVoidInvoice(id) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (reason) => api.post(`/admin/billing/invoices/${id}/void`, { reason }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: billingKeys.all }),
  });
}

// -----------------------------------------------------------------------------
// Revenue (modules 9.04–9.08)
// -----------------------------------------------------------------------------

export function useRevenueDashboard({ months = 12, churnDays = 30 } = {}) {
  return useQuery({
    queryKey: billingKeys.revenue({ months, churnDays }),
    queryFn: ({ signal }) => api.get('/admin/revenue', { query: { months, churnDays }, signal }),
    select: (payload) => payload.data,
    // These are aggregates over the whole database. Refetching them on every
    // window focus is a lot of query for a number that moves once a day.
    staleTime: 5 * 60_000,
  });
}

// -----------------------------------------------------------------------------
// Downloads
// -----------------------------------------------------------------------------

/**
 * Fetch a file through the API client and hand it to the browser.
 *
 * A plain `<a href>` cannot be used: these endpoints need an `Authorization`
 * header, and a link sends none. Going through `apiRequest` also means a
 * download inherits the silent token-refresh-and-replay — otherwise clicking
 * "Download" sixteen minutes after loading the page logs you out.
 *
 * @param {string} path
 * @param {string} filename
 * @param {object} [query]
 */
export async function downloadFile(path, filename, query) {
  const blob = await apiRequest(path, { method: 'GET', raw: true, query });

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();

  // Revoking immediately can cancel the download in Safari; a tick is enough.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadInvoicePdf(invoice, { admin = false } = {}) {
  const base = admin ? '/admin/billing/invoices' : '/billing/invoices';
  return downloadFile(`${base}/${invoice.id}/pdf`, `${invoice.number}.pdf`, { download: 'true' });
}

export function exportInvoicesCsv(filters) {
  const stamp = new Date().toISOString().slice(0, 10);
  return downloadFile('/admin/billing/invoices/export', `invoices-${stamp}.csv`, filters);
}
