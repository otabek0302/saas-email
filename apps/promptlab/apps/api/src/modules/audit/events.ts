/**
 * S4 AUDIT-SERVICE — event-name constants.
 *
 * The audit service is the UNIVERSAL SINK: it subscribes to every
 * domain event listed below. Each event becomes exactly one append-only
 * row in `audit_events`.
 *
 * Names are re-exported from @promptlab/events so this module never
 * hand-writes event strings (single source of truth).
 */

import { EVENT_NAMES } from '@promptlab/events';

/**
 * Tombstone events — `retain_until = NULL` (indefinite retention).
 * Required for compliance auditing of delete/disconnect operations.
 */
export const TOMBSTONE_EVENTS = [
  EVENT_NAMES.ACCOUNT_DELETED,
  EVENT_NAMES.WORKSPACE_DELETED,
  EVENT_NAMES.EXPORT_DOWNLOADED,
] as const;

/**
 * Universal sink subscription list — all domain events the audit
 * service writes a row for. Wired in audit.module.ts via sinks.ts.
 */
export const AUDIT_SINK_EVENTS = [
  // S1 IDENTITY
  EVENT_NAMES.AUTH_USER_SIGNED_UP,
  EVENT_NAMES.AUTH_EMAIL_VERIFIED,
  EVENT_NAMES.AUTH_PASSWORD_RESET_REQUESTED,
  // S7 WORKSPACE
  EVENT_NAMES.WORKSPACE_CREATED,
  EVENT_NAMES.WORKSPACE_SEAT_INVITED,
  EVENT_NAMES.WORKSPACE_SEAT_ADDED,
  EVENT_NAMES.WORKSPACE_SEAT_REMOVED,
  EVENT_NAMES.WORKSPACE_DELETED,
  EVENT_NAMES.WORKSPACE_RESTORED,
  // S8 CONNECTOR
  EVENT_NAMES.ACCOUNT_CONNECTED,
  EVENT_NAMES.ACCOUNT_REVOKED,
  EVENT_NAMES.ACCOUNT_DISCONNECTED,
  EVENT_NAMES.ACCOUNT_DELETED,
  EVENT_NAMES.ACCOUNT_RESTORED,
  // S9 SYNC
  EVENT_NAMES.ACCOUNT_SYNC_STARTED,
  EVENT_NAMES.ACCOUNT_SYNC_COMPLETED,
  EVENT_NAMES.ACCOUNT_SYNC_FAILED,
  // S10 EXTRACTION-AI
  EVENT_NAMES.EXTRACTION_RUN_STARTED,
  EVENT_NAMES.EXTRACTION_RUN_COMPLETED,
  // S11 DATA
  EVENT_NAMES.EXTRACTION_RECORD_CREATED,
  EVENT_NAMES.EXTRACTION_RECORD_CONFIRMED,
  EVENT_NAMES.EXTRACTION_RECORD_REJECTED,
  EVENT_NAMES.EXTRACTION_RECORD_REPARSED,
  // S12 EXPORT
  EVENT_NAMES.EXPORT_CREATED,
  EVENT_NAMES.EXPORT_READY,
  EVENT_NAMES.EXPORT_DOWNLOADED,
  EVENT_NAMES.EXPORT_EXPIRED,
  // S6 PAYMENT
  EVENT_NAMES.SUBSCRIPTION_TRIAL_STARTED,
  EVENT_NAMES.SUBSCRIPTION_TRIAL_EXTENDED,
  EVENT_NAMES.SUBSCRIPTION_TRIAL_EXPIRED,
  EVENT_NAMES.SUBSCRIPTION_UPGRADED,
  EVENT_NAMES.SUBSCRIPTION_CANCELED,
] as const;

/**
 * Internal meta-events emitted by audit itself.
 * `audit.read.super_admin` is written whenever SUPER_ADMIN accesses
 * a workspace audit log they are not a member of (meta-audit).
 */
export const AUDIT_META_EVENTS = {
  AUDIT_READ_SUPER_ADMIN: 'audit.read.super_admin',
  AUDIT_EXPORT_REQUESTED: 'audit.export.requested',
  AUDIT_RETENTION_PURGED: 'audit.retention.purged',
} as const;

/**
 * Retention policy:
 *   - tombstones: retain_until = NULL (indefinite)
 *   - routine:    retain_until = now + 2 years, then archive
 */
export const ROUTINE_RETENTION_DAYS = 365 * 2;
