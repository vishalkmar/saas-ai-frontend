import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '../api-client.js';
import { formatDateTime } from '../format.js';

/**
 * Support tickets (Phase 31).
 *
 * Two sides of the same tickets: the customer's (`/tickets`, public thread
 * only) and staff's (`/admin/tickets`, internal notes included). They share
 * nothing in the cache — a staff view must never be served to a customer
 * screen from a shared key.
 */

export const supportKeys = {
  mine: (filters) => ['support', 'mine', filters],
  myTicket: (id) => ['support', 'mine', 'ticket', id],
  queue: (filters) => ['support', 'queue', filters],
  staffTicket: (id) => ['support', 'queue', 'ticket', id],
  assignees: ['support', 'assignees'],
};

// --- customer ------------------------------------------------------------------

export function useMyTickets(filters = {}) {
  return useQuery({
    queryKey: supportKeys.mine(filters),
    queryFn: ({ signal }) => api.get('/tickets', { query: filters, signal }),
    select: (payload) => payload.data,
  });
}

export function useMyTicket(id) {
  return useQuery({
    queryKey: supportKeys.myTicket(id),
    queryFn: ({ signal }) => api.get(`/tickets/${id}`, { signal }),
    select: (payload) => payload.data,
    enabled: Boolean(id),
    // A reply from support should appear without a reload.
    refetchInterval: 30_000,
  });
}

export function useRaiseTicket() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body) => api.post('/tickets', body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['support', 'mine'] }),
  });
}

export function useReplyToTicket(id) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body) => api.post(`/tickets/${id}/reply`, { body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['support', 'mine'] }),
  });
}

export function useCloseTicket(id) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.post(`/tickets/${id}/close`, {}),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['support', 'mine'] }),
  });
}

// --- staff -------------------------------------------------------------------

export function useTicketQueue(filters = {}) {
  return useQuery({
    queryKey: supportKeys.queue(filters),
    queryFn: ({ signal }) => api.get('/admin/tickets', { query: filters, signal }),
    // The queue is a live list; a minute is as stale as it should get.
    refetchInterval: 60_000,
  });
}

export function useStaffTicket(id) {
  return useQuery({
    queryKey: supportKeys.staffTicket(id),
    queryFn: ({ signal }) => api.get(`/admin/tickets/${id}`, { signal }),
    select: (payload) => payload.data,
    enabled: Boolean(id),
    refetchInterval: 30_000,
  });
}

export function useAssignees() {
  return useQuery({
    queryKey: supportKeys.assignees,
    queryFn: ({ signal }) => api.get('/admin/tickets/assignees', { signal }),
    select: (payload) => payload.data,
    staleTime: 5 * 60_000,
  });
}

export function useStaffReply(id) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body) => api.post(`/admin/tickets/${id}/reply`, body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['support', 'queue'] }),
  });
}

export function useUpdateTicket(id) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (patch) => api.patch(`/admin/tickets/${id}`, patch),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['support', 'queue'] }),
  });
}

export const PRIORITIES = ['LOW', 'NORMAL', 'HIGH', 'URGENT'];

export const SLA_TONES = {
  breached: 'danger',
  at_risk: 'warning',
  on_track: 'info',
  paused: 'neutral',
  met: 'success',
};

export const SLA_LABELS = {
  breached: 'SLA breached',
  at_risk: 'Due soon',
  on_track: 'On track',
  paused: 'Paused',
  met: 'SLA met',
};

/** When the customer should next hear from us, in their terms. */
export function expectation(ticket) {
  if (ticket.status === 'WAITING_ON_CUSTOMER') return 'Waiting for your reply';
  if (ticket.status === 'RESOLVED') return 'Resolved — reply if it is not';
  if (ticket.status === 'CLOSED') return 'Closed';
  if (!ticket.firstResponseAt && ticket.sla?.firstResponseDueAt) {
    return `First response by ${formatDateTime(ticket.sla.firstResponseDueAt)}`;
  }
  if (ticket.sla?.resolutionDueAt) {
    return `Aiming to resolve by ${formatDateTime(ticket.sla.resolutionDueAt)}`;
  }
  return ticket.statusLabel;
}
