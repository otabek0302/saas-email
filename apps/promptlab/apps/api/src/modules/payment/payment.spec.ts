import { Test } from '@nestjs/testing';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { PaymentService } from './service.js';
import { TrialService } from './trial.service.js';
import { DunningService } from './dunning.service.js';
import { PaymentRepository } from './repository.js';
import { StripeAdapter } from './stripe.adapter.js';
import { PrismaService } from '../../database/prisma.service.js';

/**
 * Smoke test for payment module DI graph. Real Stripe integration
 * tests added by TASK-030 with Stripe test mode.
 */
describe('PaymentModule wiring', () => {
  it('instantiates PaymentService + TrialService + DunningService', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [EventEmitterModule.forRoot()],
      providers: [
        PaymentRepository,
        StripeAdapter,
        PaymentService,
        TrialService,
        DunningService,
        { provide: PrismaService, useValue: {} },
      ],
    }).compile();

    expect(moduleRef.get(PaymentService)).toBeDefined();
    expect(moduleRef.get(TrialService)).toBeDefined();
    expect(moduleRef.get(DunningService)).toBeDefined();
  });
});
