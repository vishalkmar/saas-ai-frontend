import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '../api-client.js';

export const tenantKeys = {
  all: ['tenants'],
  list: (filters) => ['tenants', 'list', filters ?? {}],
  detail: (id) => ['tenants', 'detail', id],
  audit: (id) => ['tenants', 'audit', id],
};

export const TENANT_STATUSES = [
  { key: 'PENDING', label: 'Pending activation' },
  { key: 'ACTIVE', label: 'Active' },
  { key: 'SUSPENDED', label: 'Suspended' },
  { key: 'CHURNED', label: 'Churned' },
];

export function useTenants(filters) {
  return useQuery({
    queryKey: tenantKeys.list(filters),
    queryFn: ({ signal }) => api.get('/admin/tenants', { query: filters, signal }),
  });
}

export function useTenant(id) {
  return useQuery({
    queryKey: tenantKeys.detail(id),
    queryFn: ({ signal }) => api.get(`/admin/tenants/${id}`, { signal }),
    enabled: Boolean(id),
    select: (payload) => payload.data,
  });
}

export function useTenantAudit(id) {
  return useQuery({
    queryKey: tenantKeys.audit(id),
    queryFn: ({ signal }) => api.get(`/admin/tenants/${id}/audit`, { signal }),
    enabled: Boolean(id),
    select: (payload) => payload.data,
  });
}

/**
 * Every provisioning action invalidates the plan and lead trees too: activating
 * moves a lead to ACTIVATED, and changing a plan changes what the customer is
 * entitled to. Refreshing only the tenant would leave the pipeline board and
 * any open plan screen showing yesterday's answer.
 */
function provisioningAction(path) {
  return function useProvisioningAction(id) {
    const queryClient = useQueryClient();
    return useMutation({
      mutationFn: (body = {}) => api.post(`/admin/tenants/${id}/${path}`, body),
      onSuccess() {
        queryClient.invalidateQueries({ queryKey: tenantKeys.all });
        queryClient.invalidateQueries({ queryKey: ['leads'] });
        queryClient.invalidateQueries({ queryKey: ['plans'] });
      },
    });
  };
}

export const useActivateTenant = provisioningAction('activate');
export const useSuspendTenant = provisioningAction('suspend');
export const useReactivateTenant = provisioningAction('reactivate');
export const useChangePlan = provisioningAction('change-plan');
export const useOffboardTenant = provisioningAction('offboard');

/** The customer's own data, as JSON. Offered at offboarding and on request. */
export async function downloadTenantExport(id, slug) {
  const blob = await api.get(`/admin/tenants/${id}/export`, { raw: true });
  const url = URL.createObjectURL(blob);

  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${slug}-export-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
