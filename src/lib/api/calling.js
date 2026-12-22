import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '../api-client.js';
import { tenantKeys } from './tenant.js';

/**
 * The calling agent (2026-12-21): one AI per workspace that phones people.
 * Backend: `/v1/calling` for the workspace, `/v1/admin/calling` for our staff.
 */

export const callingKeys = {
  all: ['calling'],
  agent: ['calling', 'agent'],
  dashboard: (days) => ['calling', 'dashboard', days],
  campaigns: ['calling', 'campaigns'],
  campaign: (id) => ['calling', 'campaigns', id],
  calls: (filters) => ['calling', 'calls', filters ?? {}],
  call: (id) => ['calling', 'call', id],
  doNotCall: ['calling', 'do-not-call'],
  admin: ['admin-calling'],
};

const data = (payload) => payload.data;
/** Calls change on their own while people talk; screens showing them keep up. */
const LIVE = 10_000;

export function useCallingAgent() {
  return useQuery({
    queryKey: callingKeys.agent,
    queryFn: ({ signal }) => api.get('/calling/agent', { signal }).then(data),
  });
}

export function useCallingDashboard(days) {
  return useQuery({
    queryKey: callingKeys.dashboard(days),
    queryFn: ({ signal }) => api.get('/calling/dashboard', { query: { days }, signal }).then(data),
    placeholderData: keepPreviousData,
    refetchInterval: LIVE,
  });
}

export function useCampaigns() {
  return useQuery({
    queryKey: callingKeys.campaigns,
    queryFn: ({ signal }) => api.get('/calling/campaigns', { signal }).then(data),
    refetchInterval: LIVE,
  });
}

export function useCampaign(id) {
  return useQuery({
    queryKey: callingKeys.campaign(id),
    queryFn: ({ signal }) => api.get(`/calling/campaigns/${id}`, { signal }).then(data),
    enabled: Boolean(id),
    refetchInterval: LIVE,
  });
}

export function useCalls(filters = {}) {
  return useQuery({
    queryKey: callingKeys.calls(filters),
    queryFn: ({ signal }) => api.get('/calling/calls', { query: filters, signal }).then(data),
    placeholderData: keepPreviousData,
    refetchInterval: LIVE,
  });
}

export function useCall(id) {
  return useQuery({
    queryKey: callingKeys.call(id),
    queryFn: ({ signal }) => api.get(`/calling/calls/${id}`, { signal }).then(data),
    enabled: Boolean(id),
    refetchInterval: LIVE,
  });
}

export function useDoNotCall() {
  return useQuery({
    queryKey: callingKeys.doNotCall,
    queryFn: ({ signal }) => api.get('/calling/do-not-call', { signal }).then(data),
  });
}

/** One change can move the dashboard, a campaign and the list: refresh them together. */
function useCallingMutation(mutationFn) {
  const client = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => client.invalidateQueries({ queryKey: callingKeys.all }),
  });
}

export function useCreateCallingAgent() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body) => api.post('/calling/agent', body).then(data),
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: callingKeys.all }),
        // The Training Studio learns about its knowledge from the overview.
        client.invalidateQueries({ queryKey: tenantKeys.all }),
      ]),
  });
}

export const useUpdateCallingAgent = () =>
  useCallingMutation((patch) => api.patch('/calling/agent', patch).then(data));

export const useConnectPhone = () => useCallingMutation((body) => api.put('/calling/phone', body).then(data));
export const useGivenNumber = () => useCallingMutation(() => api.post('/calling/phone/platform', {}).then(data));
export const useDisconnectPhone = () => useCallingMutation(() => api.delete('/calling/phone').then(data));
export const useRequestApproval = () => useCallingMutation(() => api.post('/calling/approval', {}).then(data));

export const useCreateCampaign = () =>
  useCallingMutation((body) => api.post('/calling/campaigns', body).then(data));
export const useUpdateCampaign = (id) =>
  useCallingMutation((patch) => api.patch(`/calling/campaigns/${id}`, patch).then(data));
export const useCampaignStatus = (id) =>
  useCallingMutation((body) => api.post(`/calling/campaigns/${id}/status`, body).then(data));
export const useDeleteCampaign = (id) =>
  useCallingMutation(() => api.delete(`/calling/campaigns/${id}`).then(data));

/** The server takes this many people per request; a longer list is sent in parts. */
const CONTACTS_PER_REQUEST = 1000;

export const useAddContacts = (id) =>
  useCallingMutation(async (contacts) => {
    const total = { added: 0, skipped: [] };
    for (let i = 0; i < contacts.length; i += CONTACTS_PER_REQUEST) {
      const part = contacts.slice(i, i + CONTACTS_PER_REQUEST);
      const result = await api.post(`/calling/campaigns/${id}/contacts`, { contacts: part }).then(data);
      total.added += result.added;
      total.skipped.push(...result.skipped);
    }
    return total;
  });

export const useCallOne = () => useCallingMutation((body) => api.post('/calling/calls', body).then(data));
export const useMarkCall = (id) =>
  useCallingMutation((body) => api.patch(`/calling/calls/${id}`, body).then(data));
export const useCancelCall = () =>
  useCallingMutation((id) => api.post(`/calling/calls/${id}/cancel`, {}).then(data));

/** The recording as a Blob: it needs the sign-in header, so an `<audio src>` cannot ask for it. */
export const fetchRecording = (id) => api.get(`/calling/calls/${id}/recording`, { raw: true });

export const useStartTest = () => useCallingMutation((body) => api.post('/calling/tests', body).then(data));
export const useSayInTest = () =>
  useMutation({ mutationFn: ({ id, text }) => api.post(`/calling/tests/${id}/say`, { text }).then(data) });
export const useEndTest = () => useCallingMutation((id) => api.post(`/calling/tests/${id}/end`, {}).then(data));

export const useAddDoNotCall = () =>
  useCallingMutation((body) => api.post('/calling/do-not-call', body).then(data));
export const useRemoveDoNotCall = () =>
  useCallingMutation((id) => api.delete(`/calling/do-not-call/${id}`).then(data));

// --- our staff ---------------------------------------------------------------

export function useAdminCalling() {
  return useQuery({
    queryKey: callingKeys.admin,
    queryFn: ({ signal }) => api.get('/admin/calling', { signal }).then(data),
    refetchInterval: 30_000,
  });
}

export function useUpdateCallingControls() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ tenantId, ...patch }) => api.patch(`/admin/calling/tenants/${tenantId}`, patch).then(data),
    onSuccess: () => client.invalidateQueries({ queryKey: callingKeys.admin }),
  });
}
