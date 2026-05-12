import { Injectable, Logger } from '@nestjs/common';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import { EVENT_NAMES } from '@promptlab/events';
import { PaymentRepository } from './repository.js';
import {
  PAYMENT_EVENTS,
  type SubscriptionTrialExpiredPayload,
  type SubscriptionTrialExpiringPayload,
  type SubscriptionTrialExtendedPayload,
  type SubscriptionTrialStartedPayload,
} from './events.js';

const INITIAL_TRIAL_HOURS = 72;
const EXTENDED_TRIAL_DAYS_TOTAL = 7;
const EXPIRING_NOTICE_HOURS = 24;

/**
 * Trial state machine (TASK-032).
 *
 * Transitions:
 *   email_verified → start trial (72h)
 *   first account.connected → extend to 7d total (if not already used)
 *   T-24h cron → emit trial.expiring
 *   T+0 cron → flip plan=free + emit trial.expired
 */
@Injectable()
export class TrialService {
  private readonly logger = new Logger(TrialService.name);

  constructor(
    private readonly repo: PaymentRepository,
    private readonly events: EventEmitter2,
  ) {}

  // ─── Listener: auth.email.verified → start 72h trial ──────────

  @OnEvent(EVENT_NAMES.AUTH_EMAIL_VERIFIED)
  async onEmailVerified(payload: { userId: string; workspaceId?: string }): Promise<void> {
    if (!payload.workspaceId) return; // TODO(TASK-032) — resolve via WorkspacePort if absent.
    const existing = await this.repo.findByWorkspaceId(payload.workspaceId);
    if (existing) return;

    const trialEndsAt = new Date(Date.now() + INITIAL_TRIAL_HOURS * 60 * 60 * 1000);
    const subscription = await this.repo.create({
      workspaceId: payload.workspaceId,
      stripeCustomerId: `cus_pending_${payload.workspaceId.slice(0, 8)}`,
      plan: 'trial',
      status: 'trialing',
      seatCount: 1,
      trialEndsAt,
      trialExtensionUsed: false,
    });

    const ev: SubscriptionTrialStartedPayload = {
      workspaceId: subscription.workspaceId,
      subscriptionId: subscription.id,
      trialEndsAt: trialEndsAt.toISOString(),
    };
    this.events.emit(PAYMENT_EVENTS.TRIAL_STARTED, ev);
  }

  // ─── Listener: account.connected → extend trial (first connect) ─

  @OnEvent(EVENT_NAMES.ACCOUNT_CONNECTED)
  async onAccountConnected(payload: { workspaceId: string }): Promise<void> {
    const sub = await this.repo.findByWorkspaceId(payload.workspaceId);
    if (!sub) return;
    if (sub.status !== 'trialing') return;
    if (sub.trialExtensionUsed) return;

    const newTrialEndsAt = new Date(
      Date.now() + EXTENDED_TRIAL_DAYS_TOTAL * 24 * 60 * 60 * 1000,
    );
    await this.repo.update(payload.workspaceId, {
      trialEndsAt: newTrialEndsAt,
      trialExtensionUsed: true,
    });

    const ev: SubscriptionTrialExtendedPayload = {
      workspaceId: payload.workspaceId,
      newTrialEndsAt: newTrialEndsAt.toISOString(),
      reason: 'first_account_connect',
    };
    this.events.emit(PAYMENT_EVENTS.TRIAL_EXTENDED, ev);
  }

  // ─── Cron: T-24h trial expiring notices ───────────────────────

  async sweepExpiringTrials(now: Date = new Date()): Promise<number> {
    // TODO(TASK-032) — register as BullMQ cron (every 15 minutes).
    const cutoff = new Date(now.getTime() + EXPIRING_NOTICE_HOURS * 60 * 60 * 1000);
    const candidates = await this.repo.findExpiringTrials(cutoff);

    for (const sub of candidates) {
      if (!sub.trialEndsAt) continue;
      const hoursRemaining = Math.max(
        0,
        Math.round((sub.trialEndsAt.getTime() - now.getTime()) / 3_600_000),
      );
      if (hoursRemaining > EXPIRING_NOTICE_HOURS) continue;

      const ev: SubscriptionTrialExpiringPayload = {
        workspaceId: sub.workspaceId,
        trialEndsAt: sub.trialEndsAt.toISOString(),
        hoursRemaining,
      };
      this.events.emit(PAYMENT_EVENTS.TRIAL_EXPIRING, ev);
    }

    return candidates.length;
  }

  // ─── Cron: T+0 flip to free + emit expired ────────────────────

  async sweepExpiredTrials(now: Date = new Date()): Promise<number> {
    // TODO(TASK-032) — register as BullMQ cron (every 15 minutes).
    const expired = await this.repo.findExpiredTrials(now);

    for (const sub of expired) {
      const previousPlan = sub.plan;
      await this.repo.update(sub.workspaceId, {
        plan: 'free',
        status: 'canceled',
      });
      const ev: SubscriptionTrialExpiredPayload = {
        workspaceId: sub.workspaceId,
        previousPlan,
        newPlan: 'free',
      };
      this.events.emit(PAYMENT_EVENTS.TRIAL_EXPIRED, ev);
    }

    return expired.length;
  }
}
