import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';
import Stripe from 'stripe';

/**
 * Stripe API adapter.
 *
 * Behavior depends on whether `STRIPE_SECRET_KEY` is configured:
 *
 *  - **Set** (e.g. `sk_test_...` or `sk_live_...`): outbound calls hit
 *    the real Stripe API. In test mode, the returned checkout URL
 *    renders the Stripe-hosted card form where devs can enter
 *    `4242 4242 4242 4242` etc.
 *  - **Unset**: returns deterministic stubs so the rest of the app
 *    stays usable offline / without credentials. The stub successUrl
 *    short-circuits through `/billing/return?status=success&stub=1`.
 *
 * The webhook signature verifier always uses the local HMAC
 * implementation against `STRIPE_WEBHOOK_SECRET`, matching
 * `stripe.webhooks.constructEvent`.
 */

// Must match a version the installed @types accepts. Bump when the SDK
// is upgraded; the SDK exports the literal as `Stripe.LatestApiVersion`
// but TS rejects passing a const-folded import as the literal arg.
const STRIPE_API_VERSION = '2026-04-22.dahlia' as const;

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
  // The `stripe` SDK exports `Stripe` as BOTH a class and a namespace
  // (declaration merging for nested types). TS resolves `Stripe` to the
  // namespace in a type position, so we use the constructor-instance
  // type to refer to the class instance.
  private readonly client: InstanceType<typeof Stripe> | null;

  constructor() {
    const key = process.env['STRIPE_SECRET_KEY'];
    if (key && key.trim().length > 0) {
      this.client = new Stripe(key, { apiVersion: STRIPE_API_VERSION });
      this.logger.log(
        `Stripe adapter LIVE (${key.startsWith('sk_test_') ? 'test mode' : 'live mode'})`,
      );
    } else {
      this.client = null;
      this.logger.warn(
        'STRIPE_SECRET_KEY not set — adapter is in stub mode. ' +
          'Set sk_test_... in apps/api/.env to enable the real Stripe test checkout form.',
      );
    }
  }

  /**
   * Resolve the priceId for a plan. Honors env-provided IDs so prod can
   * override defaults; falls back to stubbed names that exist on no
   * Stripe account (only acceptable in stub mode).
   */
  private resolvePriceId(priceLookup: string): string {
    const fromEnv = process.env[priceLookup];
    if (fromEnv && fromEnv.trim().length > 0) return fromEnv.trim();
    return priceLookup.toLowerCase();
  }

  async createCustomer(email: string, workspaceId: string): Promise<StripeCustomer> {
    if (this.client) {
      const customer = await this.client.customers.create({
        email,
        metadata: { workspaceId },
      });
      return { id: customer.id, email: customer.email ?? email };
    }
    this.logger.debug(`createCustomer (stub) email=${email} workspace=${workspaceId}`);
    return { id: `cus_stub_${workspaceId.slice(0, 8)}`, email };
  }

  async createCheckoutSession(params: {
    customerId: string;
    priceId: string;
    quantity: number;
    successUrl: string;
    cancelUrl: string;
  }): Promise<StripeCheckoutSession> {
    if (this.client) {
      const session = await this.client.checkout.sessions.create({
        mode: 'subscription',
        customer: params.customerId,
        line_items: [
          { price: this.resolvePriceId(params.priceId), quantity: params.quantity },
        ],
        success_url: `${params.successUrl}${params.successUrl.includes('?') ? '&' : '?'}session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: params.cancelUrl,
        allow_promotion_codes: true,
      });
      if (!session.url) {
        throw new Error('Stripe returned a session with no hosted-checkout URL');
      }
      return { id: session.id, url: session.url };
    }
    this.logger.debug(`createCheckoutSession (stub) customer=${params.customerId}`);
    return {
      id: `cs_stub_${Date.now()}`,
      url: `${params.successUrl}${params.successUrl.includes('?') ? '&' : '?'}stub=1`,
    };
  }

  async createPortalSession(customerId: string, returnUrl: string): Promise<StripePortalSession> {
    if (this.client) {
      const session = await this.client.billingPortal.sessions.create({
        customer: customerId,
        return_url: returnUrl,
      });
      return { url: session.url };
    }
    this.logger.debug(`createPortalSession (stub) customer=${customerId}`);
    return { url: `${returnUrl}?portal-stub=1` };
  }

  async updateSubscriptionQuantity(
    subscriptionId: string,
    quantity: number,
  ): Promise<StripeSubscriptionUpdate> {
    if (this.client) {
      // Stripe API moved per-item quantity to `items[].quantity` — fetch
      // the first item id from the live subscription and update it.
      const live = await this.client.subscriptions.retrieve(subscriptionId);
      const item = live.items.data[0];
      if (!item) {
        throw new Error(`Subscription ${subscriptionId} has no items to update`);
      }
      const sub = await this.client.subscriptions.update(subscriptionId, {
        items: [{ id: item.id, quantity }],
      });
      return { id: sub.id, quantity, status: sub.status };
    }
    this.logger.debug(`updateSubscriptionQuantity (stub) sub=${subscriptionId} qty=${quantity}`);
    return { id: subscriptionId, quantity, status: 'active' };
  }

  async cancelSubscription(subscriptionId: string): Promise<{ id: string; status: string }> {
    if (this.client) {
      const sub = await this.client.subscriptions.cancel(subscriptionId);
      return { id: sub.id, status: sub.status };
    }
    this.logger.debug(`cancelSubscription (stub) sub=${subscriptionId}`);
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
