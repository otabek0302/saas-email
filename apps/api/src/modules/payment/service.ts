import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import type { Invoice, Subscription } from '@prisma/client';
import type { Plan } from '@promptlab/types';
import { EVENT_NAMES } from '@promptlab/events';
import { PaymentRepository } from './repository.js';
import { StripeAdapter } from './stripe.adapter.js';
import {
  PAYMENT_EVENTS,
  type SubscriptionCanceledPayload,
  type SubscriptionUpgradedPayload,
} from './events.js';

/**
 * Plans table (worker spec §2). Single source of truth for pricing UI
 * + checkout. Custom plan triggers `mailto:sales@trypromptlab.com`.
 */
export const PLANS_CATALOG = {
  free: { id: 'free', priceEurPerMonth: 0, perSeat: false, ctaType: 'self_service' as const },
  pro: { id: 'pro', priceEurPerMonth: 15, perSeat: false, ctaType: 'checkout' as const },
  enterprise: {
    id: 'enterprise',
    priceEurPerMonth: 99,
    perSeat: true,
    ctaType: 'checkout' as const,
  },
  custom: {
    id: 'custom',
    priceEurPerMonth: null,
    perSeat: false,
    ctaType: 'mailto' as const,
    mailto: 'sales@trypromptlab.com',
  },
} as const;

export interface CheckoutInput {
  workspaceId: string;
  userId: string;
  userEmail: string;
  plan: 'pro' | 'enterprise';
  seatCount: number;
}

export interface CancelInput {
  workspaceId: string;
  userId: string;
}

@Injectable()
export class PaymentService {
  constructor(
    private readonly repo: PaymentRepository,
    private readonly stripe: StripeAdapter,
    private readonly events: EventEmitter2,
  ) {}

  // ─── Billing reads ────────────────────────────────────────────

  async getPlan(workspaceId: string): Promise<{ plan: Plan; subscription: Subscription | null }> {
    const sub = await this.repo.findByWorkspaceId(workspaceId);
    return { plan: sub?.plan ?? 'free', subscription: sub };
  }

  async listInvoices(workspaceId: string): Promise<Invoice[]> {
    return this.repo.listInvoices(workspaceId);
  }

  // ─── Checkout / Portal (TASK-030) ─────────────────────────────

  private appUrl(): string {
    return process.env['APP_URL'] || 'http://localhost:3000';
  }

  async createCheckout(input: CheckoutInput): Promise<{ url: string }> {
    let sub = await this.repo.findByWorkspaceId(input.workspaceId);
    if (!sub) {
      const customer = await this.stripe.createCustomer(input.userEmail, input.workspaceId);
      sub = await this.repo.create({
        workspaceId: input.workspaceId,
        stripeCustomerId: customer.id,
        plan: 'trial',
        status: 'trialing',
        seatCount: input.seatCount,
      });
    }

    // Env-var lookup keys that the adapter will resolve to real Stripe
    // price IDs (e.g. `price_1Nx...`). When unset, the adapter is in stub
    // mode and the value is irrelevant.
    const priceId = input.plan === 'pro' ? 'STRIPE_PRICE_PRO' : 'STRIPE_PRICE_ENTERPRISE';
    const appUrl = this.appUrl();
    const session = await this.stripe.createCheckoutSession({
      customerId: sub.stripeCustomerId,
      priceId,
      quantity: input.seatCount,
      successUrl: `${appUrl}/billing/return?status=success`,
      cancelUrl: `${appUrl}/billing/return?status=cancel`,
    });
    return { url: session.url };
  }

  async createPortalLink(workspaceId: string): Promise<{ url: string }> {
    const sub = await this.repo.findByWorkspaceId(workspaceId);
    if (!sub) throw new NotFoundException('no_subscription');
    const portal = await this.stripe.createPortalSession(
      sub.stripeCustomerId,
      `${this.appUrl()}/billing`,
    );
    return { url: portal.url };
  }

  async downgradeToFree(workspaceId: string, actorUserId: string): Promise<Subscription> {
    const sub = await this.repo.findByWorkspaceId(workspaceId);
    if (!sub) throw new NotFoundException('no_subscription');
    if (sub.stripeSubscriptionId) {
      await this.stripe.cancelSubscription(sub.stripeSubscriptionId);
    }
    const updated = await this.repo.update(workspaceId, {
      plan: 'free',
      status: 'canceled',
    });
    const ev: SubscriptionUpgradedPayload = {
      workspaceId,
      fromPlan: sub.plan,
      toPlan: 'free',
      seatCount: updated.seatCount,
      status: updated.status,
    };
    this.events.emit(PAYMENT_EVENTS.UPGRADED, ev);
    return updated;
  }

  async cancelSubscription(input: CancelInput): Promise<void> {
    const sub = await this.repo.findByWorkspaceId(input.workspaceId);
    if (!sub) throw new NotFoundException('no_subscription');
    if (sub.stripeSubscriptionId) {
      await this.stripe.cancelSubscription(sub.stripeSubscriptionId);
    }
    await this.repo.update(input.workspaceId, { status: 'canceled' });

    const ev: SubscriptionCanceledPayload = {
      workspaceId: input.workspaceId,
      canceledByUserId: input.userId,
      effectiveAt: new Date().toISOString(),
    };
    this.events.emit(PAYMENT_EVENTS.CANCELED, ev);
  }

  // ─── Per-seat sync (TASK-031) ─────────────────────────────────

  async syncSeatCount(workspaceId: string, count: number): Promise<void> {
    const sub = await this.repo.findByWorkspaceId(workspaceId);
    if (!sub) return;
    if (sub.plan !== 'enterprise') {
      await this.repo.update(workspaceId, { seatCount: count });
      return;
    }
    if (sub.stripeSubscriptionId) {
      await this.stripe.updateSubscriptionQuantity(sub.stripeSubscriptionId, count);
    }
    await this.repo.update(workspaceId, { seatCount: count });
  }

  // ─── Listeners: seat added/removed → Stripe quantity update ──

  @OnEvent(EVENT_NAMES.WORKSPACE_SEAT_ADDED)
  async onSeatAdded(payload: { workspaceId: string; newSeatCount: number }): Promise<void> {
    await this.syncSeatCount(payload.workspaceId, payload.newSeatCount);
  }

  @OnEvent(EVENT_NAMES.WORKSPACE_SEAT_REMOVED)
  async onSeatRemoved(payload: { workspaceId: string; newSeatCount: number }): Promise<void> {
    await this.syncSeatCount(payload.workspaceId, payload.newSeatCount);
  }

  // ─── Authorization guard helper ───────────────────────────────

  assertOwner(actorRole: string | null): void {
    if (actorRole !== 'workspace_owner') {
      throw new ForbiddenException('only_owner_can_manage_billing');
    }
  }
}
