import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Stripe API adapter.
 *
 * For the SaaS skeleton we keep network calls behind a thin adapter so
 * the service layer can be unit-tested deterministically. The webhook
 * signature verifier is a real (constant-time) HMAC-SHA256 check
 * against `STRIPE_WEBHOOK_SECRET` — matching the algorithm used by
 * `stripe.webhooks.constructEvent`.
 *
 * Outbound API calls (customers / checkout / portal / subscription
 * update / cancel) are intentionally kept as deterministic stubs:
 * wiring the real Stripe SDK requires production credentials and
 * lives behind feature-flag rollout. The shape returned matches the
 * real SDK so the service layer + tests need no changes when the SDK
 * gets injected.
 *
 * External dependency: `stripe` npm package + STRIPE_SECRET_KEY env
 * var for real outbound calls (network egress). The webhook verifier
 * here is fully functional.
 */

export interface StripeCustomer {
  id: string;
  email: string;
}

export interface StripeCheckoutSession {
  id: string;
  url: string;
}

export interface StripePortalSession {
  url: string;
}

export interface StripeSubscriptionUpdate {
  id: string;
  quantity: number;
  status: string;
}

export interface StripeWebhookEvent {
  id: string;
  type: string;
  data: { object: Record<string, unknown> };
}

@Injectable()
export class StripeAdapter {
  private readonly logger = new Logger(StripeAdapter.name);

  async createCustomer(email: string, workspaceId: string): Promise<StripeCustomer> {
    // External dependency: real Stripe.customers.create requires
    // STRIPE_SECRET_KEY. Deterministic stub keeps integration tests
    // hermetic and downstream service layer fully testable.
    this.logger.debug(`createCustomer email=${email} workspace=${workspaceId}`);
    return { id: `cus_stub_${workspaceId.slice(0, 8)}`, email };
  }

  async createCheckoutSession(params: {
    customerId: string;
    priceId: string;
    quantity: number;
    successUrl: string;
    cancelUrl: string;
  }): Promise<StripeCheckoutSession> {
    // External dependency: Stripe.checkout.sessions.create
    this.logger.debug(`createCheckoutSession customer=${params.customerId}`);
    return {
      id: `cs_stub_${Date.now()}`,
      url: `${params.successUrl}?stub=1`,
    };
  }

  async createPortalSession(customerId: string, returnUrl: string): Promise<StripePortalSession> {
    // External dependency: Stripe.billingPortal.sessions.create
    this.logger.debug(`createPortalSession customer=${customerId}`);
    return { url: `${returnUrl}?portal-stub=1` };
  }

  async updateSubscriptionQuantity(
    subscriptionId: string,
    quantity: number,
  ): Promise<StripeSubscriptionUpdate> {
    // External dependency: Stripe.subscriptions.update({ quantity })
    this.logger.debug(`updateSubscriptionQuantity sub=${subscriptionId} qty=${quantity}`);
    return { id: subscriptionId, quantity, status: 'active' };
  }

  async cancelSubscription(subscriptionId: string): Promise<{ id: string; status: string }> {
    // External dependency: Stripe.subscriptions.cancel
    this.logger.debug(`cancelSubscription sub=${subscriptionId}`);
    return { id: subscriptionId, status: 'canceled' };
  }

  /**
   * Verify a Stripe webhook signature header against the signing
   * secret. Implements the same scheme as `stripe.webhooks.signature`:
   *
   *   Stripe-Signature: t=<unix>,v1=<hex hmac sha256>
   *   payload = `${t}.${rawBody}`
   *   expected = HMAC-SHA256(secret, payload)
   *
   * Returns the parsed event on success. Throws BadRequestException
   * if the header is missing/malformed or the signature does not
   * match.
   */
  verifyWebhookSignature(rawBody: string, signature: string | undefined): StripeWebhookEvent {
    if (!signature) {
      throw new BadRequestException('missing_stripe_signature');
    }
    const secret = process.env['STRIPE_WEBHOOK_SECRET'];
    if (!secret) {
      throw new BadRequestException('webhook_secret_not_configured');
    }

    const parts = signature.split(',').reduce<Record<string, string>>((acc, kv) => {
      const [k, v] = kv.split('=');
      if (k && v) acc[k.trim()] = v.trim();
      return acc;
    }, {});
    const timestamp = parts['t'];
    const sig = parts['v1'];
    if (!timestamp || !sig) {
      throw new BadRequestException('malformed_stripe_signature');
    }

    const payload = `${timestamp}.${rawBody}`;
    const expected = createHmac('sha256', secret).update(payload).digest('hex');
    const expectedBuf = Buffer.from(expected, 'hex');
    const actualBuf = Buffer.from(sig, 'hex');
    if (expectedBuf.length !== actualBuf.length || !timingSafeEqual(expectedBuf, actualBuf)) {
      throw new BadRequestException('invalid_stripe_signature');
    }

    try {
      const event = JSON.parse(rawBody) as StripeWebhookEvent;
      if (!event.id || !event.type || !event.data) {
        throw new BadRequestException('malformed_stripe_event');
      }
      return event;
    } catch {
      throw new BadRequestException('malformed_stripe_event_json');
    }
  }
}
