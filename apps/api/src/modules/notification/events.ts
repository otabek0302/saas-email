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
