/**
 * PaymentPort — S6 PAYMENT-SERVICE contract.
 * Consumed by S7 (seat-count updates), S8 (trial-extension trigger), S13 (admin refunds).
 */

import type { Plan, SubscriptionStatus } from '@promptlab/types';

export interface SubscriptionSnapshot {
  id: string;
  workspaceId: string;
  plan: Plan;
  status: SubscriptionStatus;
  seatCount: number;
  trialEndsAt: Date | null;
  trialExtensionUsed: boolean;
  currentPeriodEnd: Date | null;
}

export interface PaymentPort {
  getSubscription(workspaceId: string): Promise<SubscriptionSnapshot | null>;
  extendTrialOnFirstConnect(workspaceId: string): Promise<SubscriptionSnapshot | null>;
  updateSeatCount(workspaceId: string, count: number): Promise<void>;
}
