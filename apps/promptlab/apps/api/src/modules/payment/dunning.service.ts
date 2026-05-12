import { Injectable, Logger } from '@nestjs/common';
import { PaymentRepository } from './repository.js';

/**
 * Dunning service — handles past_due subscriptions.
 *
 * BullMQ cron retries failed Stripe invoices on a schedule. Real registration
 * happens via @nestjs/bull or a Processor decorator in TASK-030.
 */
@Injectable()
export class DunningService {
  private readonly logger = new Logger(DunningService.name);

  constructor(private readonly repo: PaymentRepository) {}

  /**
   * Sweep past_due subscriptions and trigger retry / notify.
   *
   * TODO(TASK-030) — BullMQ Processor with cron expression `0 0,6,12,18 * * *`.
   * Implementation steps:
   *   1. Find subscriptions where status='past_due'
   *   2. Attempt Stripe.invoices.pay() for latest open invoice
   *   3. On final failure (after 4 attempts), flip plan=free + emit canceled
   */
  async sweepPastDue(now: Date = new Date()): Promise<{ scanned: number }> {
    this.logger.debug(`[stub] dunning sweep @ ${now.toISOString()}`);
    // TODO(TASK-030) — implement retry logic
    return { scanned: 0 };
  }
}
