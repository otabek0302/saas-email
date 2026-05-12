/**
 * S2 NOTIFICATION-SERVICE — local event names.
 *
 * S2 currently has no producer events in the canonical EVENT_NAMES
 * catalog (it is a sink). Names below are internal-only and are NOT
 * promoted to Kafka topics — they exist for in-app delivery and
 * websocket fan-out.
 */
export const NOTIFICATION_EVENTS = {
  /** Fired when a notification row is persisted; the WS gateway listens. */
  NOTIFICATION_CREATED: 'notification.created',
  /** Fired when a user marks a notification as read; for live unread-count. */
  NOTIFICATION_READ: 'notification.read',
} as const;

export type NotificationEventName =
  (typeof NOTIFICATION_EVENTS)[keyof typeof NOTIFICATION_EVENTS];

export interface NotificationCreatedPayload {
  notificationId: string;
  userId: string;
  workspaceId: string | null;
  templateId: string;
  channel: 'email' | 'in_app';
}

export interface NotificationReadPayload {
  notificationId: string;
  userId: string;
  readAt: string;
}

/**
 * Email template registry (TASK-041, TASK-042).
 * Worker spec §1: 3 trial emails (welcome / feature tip / "trial ends today").
 * Operational: invites, password reset, export ready, sync failure, etc.
 */
export const TEMPLATE_IDS = {
  // Trial (TASK-041)
  TRIAL_WELCOME: 'trial.welcome',
  TRIAL_FEATURE_TIP: 'trial.feature_tip',
  TRIAL_ENDS_TODAY: 'trial.ends_today',

  // Operational (TASK-042)
  EMAIL_VERIFY: 'auth.email_verify',
  PASSWORD_RESET: 'auth.password_reset',
  SEAT_INVITE: 'workspace.seat_invite',
  EXPORT_READY: 'export.ready',
  SYNC_FAILED: 'sync.failed',
  NEEDS_REVIEW: 'extraction.needs_review',
} as const;

export type TemplateId = (typeof TEMPLATE_IDS)[keyof typeof TEMPLATE_IDS];
