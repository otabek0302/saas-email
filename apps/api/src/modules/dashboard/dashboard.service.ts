import { ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { ExtractedRecord, Workspace } from '@prisma/client';
import type { ExtractedFields, Plan, RecordStatus, SubscriptionStatus } from '@promptlab/types';
import { PrismaService } from '../../database/prisma.service.js';

/**
 * Recent records returned by the dashboard. Mirrors the web's
 * `ExtractedRecord` (apps/web/src/features/inbox/types.ts) — snake_case
 * keys, plus a stubbed source_email envelope. We intentionally avoid a
 * Prisma JOIN to raw_emails (cross-module — hybrid contract); the side
 * panel endpoint hydrates the full email body on demand.
 */
export interface DashboardRecord extends ExtractedFields {
  id: string;
  account_id: string;
  account_label: string;
  source_email: {
    message_id: string;
    subject: string;
    from: string;
    to: string[];
    received_at: string;
    body_html: string | null;
    body_text: string | null;
  };
  created_at: string;
  updated_at: string;
  llm_provider: string;
}

export interface DashboardTrial {
  plan: Plan;
  status: SubscriptionStatus;
  trial_ends_at: string | null;
  days_remaining: number | null;
}

export interface DashboardSummary {
  connected_mailboxes: number;
  total_extracted: number;
  needs_review: number;
  exports_this_month: number;
  recent_records: DashboardRecord[];
  trial: DashboardTrial | null;
}

const RECENT_RECORDS_LIMIT = 10;
const FREE_TRIAL_DAYS_DEFAULT = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Dashboard aggregation service.
 *
 * Verifies workspace ownership, then runs counts + recent-records in a
 * single parallel batch. Trial information is sourced from the
 * `subscriptions` row (S6 PAYMENT-SERVICE) when one exists; otherwise it
 * is derived from `workspaces.plan + workspaces.created_at` so brand-new
 * accounts still see a sensible trial countdown.
 */
@Injectable()
export class DashboardService {
  private readonly logger = new Logger(DashboardService.name);

  constructor(private readonly prisma: PrismaService) {}

  async summarize(userId: string, workspaceId: string): Promise<DashboardSummary> {
    const workspace = await this.prisma.workspace.findUnique({ where: { id: workspaceId } });
    if (!workspace || workspace.deletedAt) {
      throw new NotFoundException({
        code: 'WORKSPACE_NOT_FOUND',
        message: 'Workspace not found',
      });
    }
    if (workspace.ownerUserId !== userId) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'You do not have access to this workspace',
      });
    }

    const startOfMonth = monthStart(new Date());

    const [connectedMailboxes, totalExtracted, needsReview, exportsThisMonth, recentRows] =
      await Promise.all([
        this.prisma.emailAccount.count({
          where: { workspaceId, status: 'active' },
        }),
        this.prisma.extractedRecord.count({
          where: { workspaceId, deletedAt: null },
        }),
        this.prisma.extractedRecord.count({
          where: { workspaceId, deletedAt: null, status: 'needs_review' },
        }),
        this.prisma.export.count({
          where: { workspaceId, createdAt: { gte: startOfMonth } },
        }),
        this.prisma.extractedRecord.findMany({
          where: { workspaceId, deletedAt: null },
          orderBy: { createdAt: 'desc' },
          take: RECENT_RECORDS_LIMIT,
        }),
      ]);

    const trial = await this.resolveTrial(workspace).catch((err) => {
      // Trial lookup is best-effort — never block the dashboard on it.
      this.logger.warn(
        `Trial lookup failed for workspace=${workspaceId}: ${err instanceof Error ? err.message : String(err)}`,
      );
      return null;
    });

    return {
      connected_mailboxes: connectedMailboxes,
      total_extracted: totalExtracted,
      needs_review: needsReview,
      exports_this_month: exportsThisMonth,
      recent_records: recentRows.map((row) => this.toDashboardRecord(row, workspace)),
      trial,
    };
  }

  // ─── helpers ─────────────────────────────────────────────────────

  private async resolveTrial(workspace: Workspace): Promise<DashboardTrial | null> {
    const sub = await this.prisma.subscription.findUnique({
      where: { workspaceId: workspace.id },
    });

    if (sub) {
      if (sub.status !== 'trialing') {
        return {
          plan: sub.plan as Plan,
          status: sub.status as SubscriptionStatus,
          trial_ends_at: sub.trialEndsAt ? sub.trialEndsAt.toISOString() : null,
          days_remaining: null,
        };
      }
      const trialEndsAt = sub.trialEndsAt ?? this.fallbackTrialEnd(workspace);
      return {
        plan: sub.plan as Plan,
        status: 'trialing',
        trial_ends_at: trialEndsAt.toISOString(),
        days_remaining: daysUntil(trialEndsAt),
      };
    }

    // No subscription row yet — derive a synthetic trial from the
    // workspace plan + creation time so the UI never shows "Plan: —".
    const plan = workspace.plan as Plan;
    if (plan !== 'trial') {
      return {
        plan,
        status: 'active',
        trial_ends_at: null,
        days_remaining: null,
      };
    }
    const trialEndsAt = this.fallbackTrialEnd(workspace);
    return {
      plan: 'trial',
      status: 'trialing',
      trial_ends_at: trialEndsAt.toISOString(),
      days_remaining: daysUntil(trialEndsAt),
    };
  }

  private fallbackTrialEnd(workspace: Workspace): Date {
    return new Date(workspace.createdAt.getTime() + FREE_TRIAL_DAYS_DEFAULT * DAY_MS);
  }

  /**
   * Convert a Prisma `extracted_records` row into the snake_case
   * `ExtractedRecord` envelope the web table consumes. The source_email
   * stub mirrors what S11's side-panel handler returns today (sub-system
   * hasn't decrypted bodies yet); the dashboard widget only renders the
   * supplier/SKU/total cells, so empty subject/from is acceptable.
   */
  private toDashboardRecord(row: ExtractedRecord, workspace: Workspace): DashboardRecord {
    const fields = (row.fields ?? {}) as Partial<ExtractedFields>;
    const confidence = (row.confidence ?? {}) as Record<string, number>;
    const status = prismaStatusToContract(row.status as PrismaRecordStatusValue);
    return {
      id: row.id,
      account_id: '',
      account_label: '',
      status,
      date_received:
        typeof fields.date_received === 'string'
          ? fields.date_received
          : row.createdAt.toISOString(),
      supplier: typeof fields.supplier === 'string' ? fields.supplier : '',
      product_or_sku: typeof fields.product_or_sku === 'string' ? fields.product_or_sku : '',
      quantity: numericOrNull(fields.quantity),
      unit_price: numericOrNull(fields.unit_price),
      total: numericOrNull(fields.total),
      currency: typeof fields.currency === 'string' ? fields.currency : null,
      delivery_type: fields.delivery_type ?? null,
      lead_time: typeof fields.lead_time === 'string' ? fields.lead_time : null,
      payment_terms: typeof fields.payment_terms === 'string' ? fields.payment_terms : null,
      payment_method: fields.payment_method ?? null,
      attachments: Array.isArray(fields.attachments) ? fields.attachments : [],
      confidence,
      source_email: {
        message_id: row.rawEmailId,
        subject: '',
        from: '',
        to: [],
        received_at:
          typeof fields.date_received === 'string'
            ? fields.date_received
            : row.createdAt.toISOString(),
        body_html: null,
        body_text: null,
      },
      created_at: row.createdAt.toISOString(),
      updated_at: row.createdAt.toISOString(),
      llm_provider: workspace.llmProvider,
    };
  }
}

// ─── module-local helpers ──────────────────────────────────────────

type PrismaRecordStatusValue = 'needs_review' | 'confirmed' | 'rejected';

function prismaStatusToContract(status: PrismaRecordStatusValue): RecordStatus {
  switch (status) {
    case 'needs_review':
      return 'needs-review';
    case 'confirmed':
      return 'confirmed';
    case 'rejected':
      return 'rejected';
    default:
      return 'needs-review';
  }
}

function monthStart(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

function daysUntil(target: Date): number {
  return Math.max(0, Math.ceil((target.getTime() - Date.now()) / DAY_MS));
}

function numericOrNull(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string') {
    const parsed = Number(v);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}
