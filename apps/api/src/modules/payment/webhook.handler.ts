import { Body, Controller, Headers, Logger, Post } from '@nestjs/common';
import { StripeAdapter } from './stripe.adapter.js';
import { PaymentRepository } from './repository.js';

/**
 * Stripe webhook handler — TASK-030 / TASK-031.
 *
 * Responsibilities:
 *   1. Verify signature with STRIPE_WEBHOOK_SECRET
 *      Missing/invalid signature → BadRequestException (HTTP 400) with
 *      structured error envelope. We do NOT swallow signature errors —
 *      Stripe documents that a 400 on bad signature is the correct
 *      response (Stripe will not retry on 4xx, but a successful retry
 *      requires a valid signature anyway).
 *   2. Idempotency: check event.id against processed_webhooks table
 *   3. Route by event.type → service handler
 *   4. Return 200 only on success — Stripe retries on non-2xx for
 *      transient (5xx) failures.
 *
 * Path is mounted OUTSIDE the /api prefix (see server.ts excludes) so
 * the route is `/webhooks/stripe`.
 */
@Controller('webhooks/stripe')
export class StripeWebhookController {
  private readonly logger = new Logger(StripeWebhookController.name);

  constructor(
    private readonly stripe: StripeAdapter,
    private readonly repo: PaymentRepository,
  ) {}

  @Post()
  async handle(
    @Headers('stripe-signature') signature: string | undefined,
    @Body() body: unknown,
  ): Promise<{ received: true }> {
    // Signature verification — let BadRequestException (HTTP 400 with
    // `code` envelope from Nest's exception filter) propagate. TASK-031
    // requires 4xx on missing/invalid signature, never 200.
    const event = this.stripe.verifyWebhookSignature(JSON.stringify(body), signature);
    this.logger.debug(`[stub] webhook received type=${event.type}`);

    // TODO(TASK-030) — implement idempotency check before processing:
    //   const dupe = await this.repo.findProcessedWebhook(event.id);
    //   if (dupe) return { received: true };

    // TODO(TASK-030) — route by event.type:
    //   customer.subscription.created/updated/deleted → upsert subscription
    //   invoice.paid / invoice.payment_failed → upsert invoice + dunning trigger
    //   checkout.session.completed → activate subscription

    return { received: true };
  }
}
