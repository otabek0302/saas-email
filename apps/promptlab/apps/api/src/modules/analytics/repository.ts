import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import { MATERIALIZED_VIEWS } from './events.js';

/**
 * S5 ANALYTICS-SERVICE — repository.
 *
 * Reads materialized views (defined in TASK-001) and inserts into
 * analytics_* fact tables. Uses $queryRaw because:
 *   1. Materialized views are not modelled in Prisma schema.
 *   2. Fact-table writes are append-only inserts with no relations.
 *
 * No JOINs across module-owned tables — analytics writes only to
 * analytics_* tables and reads only from mv_* views.
 */

export interface MrrRow {
  mrr_cents: number;
  arr_cents: number;
  active_subscriptions: number;
  churn_30d: number;
  as_of: Date;
}

export interface TrialFunnelRow {
  total_signups: number;
  trial_started: number;
  trial_extended_to_7: number;
  trial_converted: number;
  trial_expired_to_free: number;
}

export interface SyncHealthRow {
  account_id: string;
  workspace_id: string;
  success_rate_24h: number;
  median_latency_ms: number;
  failures_24h: number;
}

export interface LlmCostRow {
  workspace_id: string;
  provider: string;
  cost_cents: number;
  tokens_in: number;
  tokens_out: number;
  runs: number;
  day: Date;
}

export interface ExportRow {
  workspace_id: string;
  format: string;
  count: number;
  day: Date;
}

@Injectable()
export class AnalyticsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async getMrrSnapshot(): Promise<MrrRow | null> {
    const rows = await this.prisma.$queryRawUnsafe<MrrRow[]>(
      `SELECT mrr_cents, arr_cents, active_subscriptions, churn_30d, as_of
       FROM mv_mrr_snapshot
       ORDER BY as_of DESC
       LIMIT 1`,
    );
    return rows[0] ?? null;
  }

  async getTrialFunnel(windowDays: number): Promise<TrialFunnelRow | null> {
    const rows = await this.prisma.$queryRawUnsafe<TrialFunnelRow[]>(
      `SELECT total_signups, trial_started, trial_extended_to_7,
              trial_converted, trial_expired_to_free
       FROM mv_trial_funnel
       WHERE window_days = $1
       LIMIT 1`,
      windowDays,
    );
    return rows[0] ?? null;
  }

  async getSyncHealth(limit = 100): Promise<SyncHealthRow[]> {
    return this.prisma.$queryRawUnsafe<SyncHealthRow[]>(
      `SELECT account_id, workspace_id, success_rate_24h,
              median_latency_ms, failures_24h
       FROM mv_sync_health
       ORDER BY failures_24h DESC
       LIMIT $1`,
      limit,
    );
  }

  async getLlmCost(days: number): Promise<LlmCostRow[]> {
    return this.prisma.$queryRawUnsafe<LlmCostRow[]>(
      `SELECT workspace_id, provider, cost_cents, tokens_in, tokens_out, runs, day
       FROM mv_llm_cost
       WHERE day >= now() - ($1 || ' days')::interval
       ORDER BY day DESC`,
      String(days),
    );
  }

  async getExports(days: number): Promise<ExportRow[]> {
    return this.prisma.$queryRawUnsafe<ExportRow[]>(
      `SELECT workspace_id, format, count, day
       FROM mv_exports
       WHERE day >= now() - ($1 || ' days')::interval
       ORDER BY day DESC`,
      String(days),
    );
  }

  /**
   * Concurrent refresh of all materialized views. Called every 15min
   * by refresh.cron.ts. CONCURRENTLY requires a unique index on each
   * MV (created in TASK-001).
   */
  async refreshAll(): Promise<{ view: string; ok: boolean; error?: string }[]> {
    const results: { view: string; ok: boolean; error?: string }[] = [];
    for (const view of MATERIALIZED_VIEWS) {
      try {
        await this.prisma.$executeRawUnsafe(`REFRESH MATERIALIZED VIEW CONCURRENTLY ${view}`);
        results.push({ view, ok: true });
      } catch (err) {
        results.push({ view, ok: false, error: (err as Error).message });
      }
    }
    return results;
  }

  // ─────────────────────────────────────────────────────────────────
  // Fact-table writers — invoked from sinks.ts on event arrival.
  // Each fact table is a thin append-only projection (no UPDATE).
  // ─────────────────────────────────────────────────────────────────

  async writeSignupFact(input: {
    userId: string;
    occurredAt: Date;
    verified: boolean;
  }): Promise<void> {
    await this.prisma.$executeRawUnsafe(
      `INSERT INTO analytics_signup_facts (user_id, occurred_at, verified)
       VALUES ($1::uuid, $2, $3)
       ON CONFLICT (user_id) DO UPDATE SET verified = EXCLUDED.verified OR analytics_signup_facts.verified`,
      input.userId,
      input.occurredAt,
      input.verified,
    );
  }

  async writeSubscriptionFact(input: {
    workspaceId: string;
    action: string;
    occurredAt: Date;
    mrrDeltaCents: number;
  }): Promise<void> {
    await this.prisma.$executeRawUnsafe(
      `INSERT INTO analytics_subscription_facts (workspace_id, action, occurred_at, mrr_delta_cents)
       VALUES ($1::uuid, $2, $3, $4)`,
      input.workspaceId,
      input.action,
      input.occurredAt,
      input.mrrDeltaCents,
    );
  }

  async writeSyncFact(input: {
    accountId: string;
    workspaceId: string;
    action: string;
    occurredAt: Date;
    durationMs: number | null;
  }): Promise<void> {
    await this.prisma.$executeRawUnsafe(
      `INSERT INTO analytics_sync_facts (account_id, workspace_id, action, occurred_at, duration_ms)
       VALUES ($1::uuid, $2::uuid, $3, $4, $5)`,
      input.accountId,
      input.workspaceId,
      input.action,
      input.occurredAt,
      input.durationMs,
    );
  }

  async writeExtractionFact(input: {
    workspaceId: string;
    provider: string;
    occurredAt: Date;
    costCents: number;
    tokensIn: number;
    tokensOut: number;
  }): Promise<void> {
    await this.prisma.$executeRawUnsafe(
      `INSERT INTO analytics_extraction_facts
         (workspace_id, provider, occurred_at, cost_cents, tokens_in, tokens_out)
       VALUES ($1::uuid, $2, $3, $4, $5, $6)`,
      input.workspaceId,
      input.provider,
      input.occurredAt,
      input.costCents,
      input.tokensIn,
      input.tokensOut,
    );
  }

  async writeExportFact(input: {
    workspaceId: string;
    format: string;
    action: string;
    occurredAt: Date;
  }): Promise<void> {
    await this.prisma.$executeRawUnsafe(
      `INSERT INTO analytics_export_facts (workspace_id, format, action, occurred_at)
       VALUES ($1::uuid, $2, $3, $4)`,
      input.workspaceId,
      input.format,
      input.action,
      input.occurredAt,
    );
  }
}
