import { ForbiddenException, Injectable, Logger } from '@nestjs/common';
import type { Plan } from '@promptlab/types';
import { PrismaService } from '../../database/prisma.service.js';

/**
 * S10 EXTRACTION-AI — monthly LLM cap (worker spec §4 contract).
 *
 *   Free        100 parses / month / workspace
 *   Pro       5,000 parses / month / workspace
 *   Enterprise 50,000 parses / month / SEAT
 *   Custom      negotiated (stored on workspace.custom_monthly_cap)
 *
 * Cap is checked BEFORE queue dispatch. Throws ForbiddenException with a
 * machine-readable code so the web app can render a paywall CTA.
 */
@Injectable()
export class CostCapService {
  private readonly logger = new Logger(CostCapService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Asserts the workspace has remaining quota for one more extraction run.
   * Returns the new running total to let callers log it.
   */
  async assertWithinCap(input: {
    workspaceId: string;
    plan: Plan;
    seatCount: number;
    customMonthlyCap?: number | null;
  }): Promise<{ used: number; cap: number; remaining: number }> {
    const cap = this.computeCap(input);
    const used = await this.monthlyParseCount(input.workspaceId);

    if (used >= cap) {
      throw new ForbiddenException({
        code: 'LLM_MONTHLY_CAP_REACHED',
        message: `Workspace reached its monthly LLM parse cap (${used}/${cap}). Upgrade to continue.`,
        details: [{ field: 'plan', issue: `cap=${cap} used=${used} plan=${input.plan}` }],
      });
    }

    return { used, cap, remaining: cap - used };
  }

  /** Cost in USD micro-cents for the current calendar month. */
  async monthlyCostCents(workspaceId: string): Promise<number> {
    const since = this.firstOfMonth();
    const aggregate = await this.prisma.extractionRun.aggregate({
      where: {
        workspaceId,
        completedAt: { gte: since },
        status: 'completed',
      },
      _sum: { costCents: true },
    });
    return aggregate._sum.costCents ?? 0;
  }

  /** Number of completed parses this calendar month. */
  async monthlyParseCount(workspaceId: string): Promise<number> {
    const since = this.firstOfMonth();
    return this.prisma.extractionRun.count({
      where: {
        workspaceId,
        startedAt: { gte: since },
        status: { in: ['completed', 'running'] },
      },
    });
  }

  private computeCap(input: { plan: Plan; seatCount: number; customMonthlyCap?: number | null }): number {
    switch (input.plan) {
      case 'free':
      case 'trial':
        return 100;
      case 'pro':
        return 5_000;
      case 'enterprise':
        return Math.max(1, input.seatCount) * 50_000;
      case 'custom':
        return input.customMonthlyCap ?? 100_000;
      default:
        return 0;
    }
  }

  private firstOfMonth(): Date {
    const now = new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  }
}
