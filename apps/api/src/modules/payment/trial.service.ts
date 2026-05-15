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
 * Second-stage "trial nearly over" warning fired when the trial has 2 hours
 * or less remaining. Distinct event from the T-24h notice so the
 * notification template can use a more urgent tone (red banner + email).
 */
const URGENT_EXPIRING_NOTICE_HOURS = 2;

/**
 * Trial state machine (TASK-032).
 *
 * Transitions:
 *   email_verified → start trial (72h)
 *   first account.connected → extend to 7d total (if not already used)
 *   T-24h cron → emit trial.expiring                  (standard notice)
 *   T-2h  cron → emit trial.expiring + URGENT log     (red banner notice)
 *   T+0   cron → flip plan=free + emit trial.expired
 *
 * ─── TODO(LOCKDOWN) — Spec step 8 enforcement policy ─────────────────
 *
 * Once the access-token `plan_status` claim is read by the API auth guard
 * (TASK-021 workspace middleware), the following endpoints MUST return
 * 402 PLAN_REQUIRED when plan_status === 'expired':
 *
 *   POST /api/exports                 → 402 PLAN_REQUIRED
 *     File: apps/api/src/modules/export/handlers.ts
 *     Reason: paid feature; expired-trial users see CSV-only on Free
 *
 *   POST /api/extractions/rules/:id/run → 402 PLAN_REQUIRED
 *     File: apps/api/src/modules/extraction-ai/handlers.ts
 *     Reason: AI cost; gate behind paid plan
 *
 *   GET /api/inbox/extracted          → still 200, but cap `limit` to 100
 *     File: apps/api/src/modules/data/handlers.ts
 *     Reason: read-only view of historical data is allowed so users
 *     can still see what they had — but pagination is capped so we
 *     don't subsidize indefinite cold-storage browsing.
 *
 * These TODOs are NOT inlined into the target modules in this PR (cross-
 * agent file-ownership boundary) — they will be picked up by the
 * consolidation pass that wires the workspace middleware.
 */
@Injectable()
export class TrialService {
  private readonly logger = new Logger(TrialService.name);

  constructor(
    private readonly repo: PaymentRepository,
    private readonly events: EventEmitter2,
  ) {}

  // ─── Listener: workspace.created → start 3-day Pro trial ──────
  //
  // Fires on EVERY signup (password + Google OAuth) since the workspace
  // module auto-provisions one workspace per new user. This is the
  // canonical hook for the spec's "3-day Pro trial on signup" — the
  // earlier AUTH_EMAIL_VERIFIED hook required the user to click through
  // a verification email first, which skips Google signups entirely.
  @OnEvent(EVENT_NAMES.WORKSPACE_CREATED)
  async onWorkspaceCreated(payload: { workspaceId: string }): Promise<void> {
    if (!payload.workspaceId) return;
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

  // ─── Cron: T-24h + T-2h trial expiring notices ─────────────────

  /**
   * Emit a `subscription.trial.expiring` event for every trial that has
   * ≤ EXPIRING_NOTICE_HOURS (24h) left. The same event is emitted again
   * when the trial reaches ≤ URGENT_EXPIRING_NOTICE_HOURS (2h) — the
   * notification subscriber uses `hoursRemaining` to pick the template
   * (standard amber banner vs. red "trial ends in N hours" banner).
   *
   * Idempotency: BullMQ is expected to dedupe on
   * `(workspaceId, bucket)` where bucket = '24h' if hoursRemaining > 2,
   * '2h' otherwise. Until BullMQ wiring lands (TASK-032), the web app
   * polls /api/billing/trial/sweep as a no-op fallback to drive the same
   * state transitions in dev.
   */
  async sweepExpiringTrials(now: Date = new Date()): Promise<number> {
    // TODO(TASK-032) — register as BullMQ cron (every 15 minutes).
    const cutoff = new Date(now.getTime() + EXPIRING_NOTICE_HOURS * 60 * 60 * 1000);
    const candidates = await this.repo.findExpiringTrials(cutoff);
    let emitted = 0;

    for (const sub of candidates) {
      if (!sub.trialEndsAt) continue;
      const hoursRemaining = Math.max(
        0,
        Math.round((sub.trialEndsAt.getTime() - now.getTime()) / 3_600_000),
      );
      if (hoursRemaining > EXPIRING_NOTICE_HOURS) continue;
      // Anything ≤ 0 hours is handled by sweepExpiredTrials — skip here
      // to avoid emitting an "expiring" notice for already-expired rows.
      if (hoursRemaining === 0 && sub.trialEndsAt.getTime() <= now.getTime()) {
        continue;
      }

      const ev: SubscriptionTrialExpiringPayload = {
        workspaceId: sub.workspaceId,
        trialEndsAt: sub.trialEndsAt.toISOString(),
        hoursRemaining,
      };
      this.events.emit(PAYMENT_EVENTS.TRIAL_EXPIRING, ev);
      emitted += 1;

      // Urgent-bucket: same payload shape, distinguished by hoursRemaining.
      // Logged at info so ops can spot last-2h warning bursts.
      if (hoursRemaining <= URGENT_EXPIRING_NOTICE_HOURS) {
        this.logger.log(
          `trial.expiring URGENT workspace=${sub.workspaceId} hoursRemaining=${hoursRemaining}`,
        );
      }
    }

    return emitted;
  }

  /**
   * Convenience wrapper for the web app's "poll the API to drive trial
   * state transitions" fallback. Runs both sweeps and returns counts —
   * the caller (web cron route / billing controller) does not need to
   * know about the internal split between expiring vs expired.
   *
   * Safe to call frequently: each sweep is O(n) over rows that hit the
   * narrow `(status='trialing', trialEndsAt <= cutoff)` index.
   */
  async runTrialSweep(now: Date = new Date()): Promise<{
    expiringNoticed: number;
    expiredFlipped: number;
  }> {
    const expiringNoticed = await this.sweepExpiringTrials(now);
    const expiredFlipped = await this.sweepExpiredTrials(now);
    return { expiringNoticed, expiredFlipped };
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
