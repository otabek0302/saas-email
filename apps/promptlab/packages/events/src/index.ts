/**
 * @promptlab/events — Kafka-shaped event name catalog + payload schemas.
 *
 * Names follow `<domain>.<noun>.<past-tense-verb>` so they map 1:1 to
 * Kafka topics when a service is extracted out of the modular monolith.
 *
 * Today events fire via in-process EventEmitter. The first service
 * extraction promotes these names to Kafka topics without producer-side
 * code changes.
 *
 * Full Zod schemas per event added by their feature task. The constant
 * below is the source of truth for ALL event names used in the system.
 */

export const EVENT_NAMES = {
  // S1 IDENTITY
  AUTH_USER_SIGNED_UP: 'auth.user.signed_up',
  AUTH_EMAIL_VERIFIED: 'auth.email.verified',
  AUTH_PASSWORD_RESET_REQUESTED: 'auth.password.reset_requested',

  // S7 WORKSPACE
  WORKSPACE_CREATED: 'workspace.created',
  WORKSPACE_SEAT_INVITED: 'workspace.seat.invited',
  WORKSPACE_SEAT_ADDED: 'workspace.seat.added',
  WORKSPACE_SEAT_REMOVED: 'workspace.seat.removed',
  WORKSPACE_DELETED: 'workspace.deleted',
  WORKSPACE_RESTORED: 'workspace.restored',

  // S8 CONNECTOR
  ACCOUNT_CONNECTED: 'account.connected',
  ACCOUNT_REVOKED: 'account.revoked',
  ACCOUNT_DISCONNECTED: 'account.disconnected',
  ACCOUNT_DELETED: 'account.deleted',
  ACCOUNT_RESTORED: 'account.restored',

  // S9 SYNC
  ACCOUNT_SYNC_STARTED: 'account.sync.started',
  ACCOUNT_SYNC_PROGRESS: 'account.sync.progress',
  ACCOUNT_SYNC_COMPLETED: 'account.sync.completed',
  ACCOUNT_SYNC_FAILED: 'account.sync.failed',
  RAW_EMAIL_RECEIVED: 'raw_email.received',

  // S10 EXTRACTION-AI
  EXTRACTION_RUN_STARTED: 'extraction.run.started',
  EXTRACTION_RUN_COMPLETED: 'extraction.run.completed',

  // S11 DATA
  EXTRACTION_RECORD_CREATED: 'extraction.record.created',
  EXTRACTION_RECORD_NEEDS_REVIEW: 'extraction.record.needs_review',
  EXTRACTION_RECORD_CONFIRMED: 'extraction.record.confirmed',
  EXTRACTION_RECORD_REJECTED: 'extraction.record.rejected',
  EXTRACTION_RECORD_REPARSED: 'extraction.record.reparsed',

  // S12 EXPORT
  EXPORT_CREATED: 'export.created',
  EXPORT_READY: 'export.ready',
  EXPORT_DOWNLOADED: 'export.downloaded',
  EXPORT_EXPIRED: 'export.expired',

  // S6 PAYMENT
  SUBSCRIPTION_TRIAL_STARTED: 'subscription.trial.started',
  SUBSCRIPTION_TRIAL_EXTENDED: 'subscription.trial.extended',
  SUBSCRIPTION_TRIAL_EXPIRING: 'subscription.trial.expiring',
  SUBSCRIPTION_TRIAL_EXPIRED: 'subscription.trial.expired',
  SUBSCRIPTION_UPGRADED: 'subscription.upgraded',
  SUBSCRIPTION_CANCELED: 'subscription.canceled',
} as const;

export type EventName = (typeof EVENT_NAMES)[keyof typeof EVENT_NAMES];

/**
 * Standard envelope. Per-event payload schemas defined in src/schemas/*
 * and added by their feature task.
 */
export interface EventEnvelope<T = unknown> {
  event_id: string;
  event_name: EventName;
  version: number;
  occurred_at: string;
  actor: { type: 'user' | 'system'; id: string | null };
  subject: { type: string; id: string };
  payload: T;
}
