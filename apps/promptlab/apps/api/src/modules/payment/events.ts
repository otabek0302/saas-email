/**
 * S6 PAYMENT-SERVICE — event-name constants + payload types.
 */
import { EVENT_NAMES } from '@promptlab/events';
import type { Plan, SubscriptionStatus } from '@promptlab/types';

export const PAYMENT_EVENTS = {
  TRIAL_STARTED: EVENT_NAMES.SUBSCRIPTION_TRIAL_STARTED,
  TRIAL_EXTENDED: EVENT_NAMES.SUBSCRIPTION_TRIAL_EXTENDED,
  TRIAL_EXPIRING: EVENT_NAMES.SUBSCRIPTION_TRIAL_EXPIRING,
  TRIAL_EXPIRED: EVENT_NAMES.SUBSCRIPTION_TRIAL_EXPIRED,
  UPGRADED: EVENT_NAMES.SUBSCRIPTION_UPGRADED,
  CANCELED: EVENT_NAMES.SUBSCRIPTION_CANCELED,
} as const;

export interface SubscriptionTrialStartedPayload {
  workspaceId: string;
  subscriptionId: string;
  trialEndsAt: string;
}

export interface SubscriptionTrialExtendedPayload {
  workspaceId: string;
  newTrialEndsAt: string;
  reason: 'first_account_connect';
}

export interface SubscriptionTrialExpiringPayload {
  workspaceId: string;
  trialEndsAt: string;
  hoursRemaining: number;
}

export interface SubscriptionTrialExpiredPayload {
  workspaceId: string;
  previousPlan: Plan;
  newPlan: 'free';
}

export interface SubscriptionUpgradedPayload {
  workspaceId: string;
  fromPlan: Plan;
  toPlan: Plan;
  seatCount: number;
  status: SubscriptionStatus;
}

export interface SubscriptionCanceledPayload {
  workspaceId: string;
  canceledByUserId: string;
  effectiveAt: string;
}
