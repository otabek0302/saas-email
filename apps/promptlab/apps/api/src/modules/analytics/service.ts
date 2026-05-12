import { Injectable, Logger } from '@nestjs/common';
import type { AnalyticsPort, MrrSnapshot, TrialFunnel } from '@promptlab/ports/analytics.js';
import { AnalyticsRepository } from './repository.js';

/**
 * S5 ANALYTICS-SERVICE — implements AnalyticsPort.
 *
 * All endpoints read from materialized views (refreshed every 15 min)
 * — never from OLTP tables. This keeps super-admin dashboards isolated
 * from production query load.
 */
@Injectable()
export class AnalyticsService implements AnalyticsPort {
  private readonly logger = new Logger(AnalyticsService.name);

  constructor(private readonly repo: AnalyticsRepository) {}

  async getMrrSnapshot(): Promise<MrrSnapshot> {
    const row = await this.repo.getMrrSnapshot();
    if (!row) {
      return {
        mrr: 0,
        arr: 0,
        activeSubscriptions: 0,
        churn30d: 0,
        asOf: new Date(),
      };
    }
    return {
      mrr: Number(row.mrr_cents) / 100,
      arr: Number(row.arr_cents) / 100,
      activeSubscriptions: Number(row.active_subscriptions),
      churn30d: Number(row.churn_30d),
      asOf: row.as_of,
    };
  }

  async getTrialFunnel(windowDays: number): Promise<TrialFunnel> {
    const row = await this.repo.getTrialFunnel(windowDays);
    if (!row) {
      return {
        totalSignups: 0,
        trialStarted: 0,
        trialExtendedTo7: 0,
        trialConverted: 0,
        trialExpiredToFree: 0,
      };
    }
    return {
      totalSignups: Number(row.total_signups),
      trialStarted: Number(row.trial_started),
      trialExtendedTo7: Number(row.trial_extended_to_7),
      trialConverted: Number(row.trial_converted),
      trialExpiredToFree: Number(row.trial_expired_to_free),
    };
  }

  /**
   * Endpoint-level helpers (not on the port — these are super-admin-only
   * dashboard concerns not consumed by other modules).
   */

  async getSyncHealth(limit = 100) {
    const rows = await this.repo.getSyncHealth(limit);
    return rows.map((r) => ({
      ...r,
      failures_24h: Number(r.failures_24h),
      median_latency_ms: Number(r.median_latency_ms),
      success_rate_24h: Number(r.success_rate_24h),
    }));
  }

  async getLlmCost(days = 30) {
    const rows = await this.repo.getLlmCost(days);
    return rows.map((r) => ({
      ...r,
      cost_cents: Number(r.cost_cents),
      tokens_in: Number(r.tokens_in),
      tokens_out: Number(r.tokens_out),
      runs: Number(r.runs),
    }));
  }

  async getExports(days = 30) {
    const rows = await this.repo.getExports(days);
    return rows.map((r) => ({ ...r, count: Number(r.count) }));
  }
}
