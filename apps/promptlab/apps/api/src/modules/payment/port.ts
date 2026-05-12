import { Injectable } from '@nestjs/common';
import type { PaymentPort, SubscriptionSnapshot } from '@promptlab/ports';
import type { Plan, SubscriptionStatus } from '@promptlab/types';
import type { Subscription } from '@prisma/client';
import { PaymentRepository } from './repository.js';
import { PaymentService } from './service.js';
import { TrialService } from './trial.service.js';

/**
 * Concrete adapter implementing PaymentPort. Other modules depend
 * on the interface symbol only.
 */
@Injectable()
export class PaymentPortImpl implements PaymentPort {
  constructor(
    private readonly repo: PaymentRepository,
    private readonly service: PaymentService,
    private readonly trial: TrialService,
  ) {}

  async getSubscription(workspaceId: string): Promise<SubscriptionSnapshot | null> {
    const sub = await this.repo.findByWorkspaceId(workspaceId);
    return sub ? toSnapshot(sub) : null;
  }

  async extendTrialOnFirstConnect(workspaceId: string): Promise<SubscriptionSnapshot | null> {
    await this.trial.onAccountConnected({ workspaceId });
    const sub = await this.repo.findByWorkspaceId(workspaceId);
    return sub ? toSnapshot(sub) : null;
  }

  async updateSeatCount(workspaceId: string, count: number): Promise<void> {
    await this.service.syncSeatCount(workspaceId, count);
  }
}

function toSnapshot(sub: Subscription): SubscriptionSnapshot {
  return {
    id: sub.id,
    workspaceId: sub.workspaceId,
    plan: sub.plan as Plan,
    status: sub.status as SubscriptionStatus,
    seatCount: sub.seatCount,
    trialEndsAt: sub.trialEndsAt,
    trialExtensionUsed: sub.trialExtensionUsed,
    currentPeriodEnd: sub.currentPeriodEnd,
  };
}
