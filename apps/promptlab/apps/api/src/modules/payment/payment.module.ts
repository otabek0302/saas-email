import { Module } from '@nestjs/common';
import { PaymentRepository } from './repository.js';
import { PaymentService } from './service.js';
import { TrialService } from './trial.service.js';
import { DunningService } from './dunning.service.js';
import { StripeAdapter } from './stripe.adapter.js';
import { PaymentPortImpl } from './port.js';
import { BillingController } from './handlers.js';
import { StripeWebhookController } from './webhook.handler.js';
import { paymentLocalProvider, PAYMENT_PORT } from './adapters/local.js';

/**
 * S6 PAYMENT-SERVICE NestJS module.
 *
 * Subscribes to:
 *   auth.email.verified      → start 72h trial (TrialService)
 *   account.connected        → extend to 7d on first connect (TrialService)
 *   workspace.seat.added     → Stripe quantity sync (PaymentService)
 *   workspace.seat.removed   → Stripe quantity sync (PaymentService)
 *
 * Publishes:
 *   subscription.trial.started / extended / expiring / expired
 *   subscription.upgraded / canceled
 *
 * TODO(TASK-030) — register BullMQ Processor for trial-sweep cron
 * and dunning cron when @nestjs/bull integration lands.
 */
@Module({
  controllers: [BillingController, StripeWebhookController],
  providers: [
    PaymentRepository,
    StripeAdapter,
    PaymentService,
    TrialService,
    DunningService,
    PaymentPortImpl,
    paymentLocalProvider,
  ],
  exports: [PAYMENT_PORT, PaymentService, TrialService],
})
export class PaymentModule {}
