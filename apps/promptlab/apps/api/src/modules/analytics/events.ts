import { EVENT_NAMES } from '@promptlab/events';

/**
 * S5 ANALYTICS-SERVICE — event-name constants.
 *
 * Analytics subscribes to a focused set of business events and writes
 * to fact tables (analytics_signup_facts, analytics_subscription_facts,
 * analytics_sync_facts, analytics_extraction_facts, analytics_export_facts).
 * Materialized views (mv_mrr_snapshot, mv_trial_funnel, etc.) sit on top
 * of those facts and refresh every 15 minutes via refresh.cron.ts.
 *
 * The fact-table DDL + materialized views live in TASK-001 schema.
 */
export const ANALYTICS_SINK_EVENTS = [
  // Signup / activation funnel
  EVENT_NAMES.AUTH_USER_SIGNED_UP,
  EVENT_NAMES.AUTH_EMAIL_VERIFIED,
  EVENT_NAMES.WORKSPACE_CREATED,
  // Trial funnel + MRR
  EVENT_NAMES.SUBSCRIPTION_TRIAL_STARTED,
  EVENT_NAMES.SUBSCRIPTION_TRIAL_EXTENDED,
  EVENT_NAMES.SUBSCRIPTION_TRIAL_EXPIRED,
  EVENT_NAMES.SUBSCRIPTION_UPGRADED,
  EVENT_NAMES.SUBSCRIPTION_CANCELED,
  // Sync health
  EVENT_NAMES.ACCOUNT_SYNC_STARTED,
  EVENT_NAMES.ACCOUNT_SYNC_COMPLETED,
  EVENT_NAMES.ACCOUNT_SYNC_FAILED,
  // LLM cost
  EVENT_NAMES.EXTRACTION_RUN_COMPLETED,
  // Export volume
  EVENT_NAMES.EXPORT_CREATED,
  EVENT_NAMES.EXPORT_DOWNLOADED,
] as const;

/**
 * Materialized views maintained by the analytics service.
 * DDL lives in TASK-001 — this module only orchestrates REFRESH.
 */
export const MATERIALIZED_VIEWS = [
  'mv_mrr_snapshot',
  'mv_trial_funnel',
  'mv_sync_health',
  'mv_llm_cost',
  'mv_exports',
] as const;

export const REFRESH_INTERVAL_MINUTES = 15;
