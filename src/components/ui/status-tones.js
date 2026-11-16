/**
 * Maps a backend status enum to a Badge tone, so a given status always reads
 * the same colour on every screen it appears on — `SUSPENDED` is red in the
 * customer directory and in the tenant's own header, without either screen
 * having to decide that for itself.
 *
 * Keys mirror the enums in backend/prisma/schema.prisma.
 */
export const STATUS_TONES = {
  // Tenant / account status
  PENDING: 'warning',
  ACTIVE: 'success',
  SUSPENDED: 'danger',
  CHURNED: 'neutral',
  INVITED: 'info',
  DISABLED: 'neutral',

  // Lead pipeline
  NEW: 'info',
  CONTACTED: 'info',
  CONTRACT_SENT: 'warning',
  SIGNED: 'success',
  ACTIVATED: 'success',
  LOST: 'neutral',

  // Contracts
  DRAFT: 'neutral',
  SENT: 'info',
  VIEWED: 'info',
  EXPIRED: 'danger',
  CANCELLED: 'neutral',

  // Invoices / payments / subscriptions
  PAID: 'success',
  OPEN: 'warning',
  OVERDUE: 'danger',
  VOID: 'neutral',
  REFUNDED: 'neutral',
  SUCCESS: 'success',
  FAILED: 'danger',
  TRIALING: 'info',
  PAST_DUE: 'danger',
  GRACE: 'warning',

  // Training / agents
  UPLOADED: 'info',
  SCANNING: 'info',
  PARSING: 'info',
  CHUNKING: 'info',
  EMBEDDING: 'info',
  INDEXED: 'success',
  ARCHIVED: 'neutral',
  LIVE: 'success',
  TRAINING: 'warning',
  PAUSED: 'neutral',

  // Integrations
  CONNECTED: 'success',
  DISCONNECTED: 'neutral',
  ERROR: 'danger',
  PENDING_VERIFICATION: 'warning',

  // Reports
  QUEUED: 'info',
  RUNNING: 'warning',
  COMPLETED: 'success',

  // Support tickets
  IN_PROGRESS: 'info',
  WAITING_ON_CUSTOMER: 'warning',
  RESOLVED: 'success',
  CLOSED: 'neutral',
};
