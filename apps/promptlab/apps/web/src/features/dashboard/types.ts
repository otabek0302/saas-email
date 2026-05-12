/**
 * Dashboard feature types (TASK-095).
 *
 * The shapes the dashboard cards consume. Distinct from API DTOs so
 * the dashboard widgets are decoupled from upstream contract churn.
 */
import type { ExtractedRecord } from '../inbox/types';
import type { Plan, SubscriptionStatus } from '@promptlab/types';

export interface DashboardSummary {
  connected_mailboxes: number;
  total_extracted: number;
  needs_review: number;
  exports_this_month: number;
  recent_records: ExtractedRecord[];
  trial: TrialState | null;
}

export interface TrialState {
  plan: Plan;
  status: SubscriptionStatus;
  trial_ends_at: string | null; // ISO
  days_remaining: number | null;
}
