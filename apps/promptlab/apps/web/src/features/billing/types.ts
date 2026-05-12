/**
 * Billing feature types (TASK-033 / TASK-034).
 *
 * Models the workspace subscription, plan catalog, and Stripe checkout
 * inputs/outputs consumed by the 4-card layout and the seat picker.
 */
import type {
  BillingCycle,
  Plan,
  SubscriptionStatus,
} from '@promptlab/types';

export type { BillingCycle, Plan, SubscriptionStatus };

/**
 * Plan tier ids surfaced in the UI. We drop "trial" here because the trial
 * is a state, not a SKU you pick from the pricing page.
 */
export const PLAN_TIERS = ['free', 'pro', 'enterprise', 'custom'] as const;
export type PlanTier = (typeof PLAN_TIERS)[number];

export interface WorkspacePlan {
  workspace_id: string;
  plan: Plan;
  cycle: BillingCycle | null;
  status: SubscriptionStatus;
  seat_count: number;
  member_count: number;
  trial_ends_at: string | null; // ISO
  trial_extension_used: boolean;
  current_period_end: string | null; // ISO
  cancel_at_period_end: boolean;
}

export interface CheckoutSessionInput {
  plan: Exclude<PlanTier, 'free' | 'custom'>;
  cycle: BillingCycle;
  seats: number; // 1 for Pro, member_count for Enterprise
  success_path?: string;
  cancel_path?: string;
}

export interface CheckoutSession {
  session_id: string;
  url: string;
}

export interface PortalSession {
  url: string;
}
