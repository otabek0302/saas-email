import { Injectable } from '@nestjs/common';
import type {
  Prisma,
  ExtractionRule,
  ExtractionRun,
  ExtractionRunStatus as PrismaRunStatus,
  ExtractionRuleStatus as PrismaRuleStatus,
} from '@prisma/client';
import { PrismaService } from '../../database/prisma.service.js';

/**
 * S10 EXTRACTION-AI — Prisma data access.
 *
 * Owns: extraction_rules, extraction_runs.
 *
 * Hybrid contract: NEVER joins to extracted_records (S11) or raw_emails
 * (S9). Both are cross-module — read via ports.
 */
@Injectable()
export class ExtractionRepository {
  constructor(private readonly prisma: PrismaService) {}

  // ─── extraction_rules (TASK-080..082) ─────────────────────────────

  createRule(data: Prisma.ExtractionRuleUncheckedCreateInput): Promise<ExtractionRule> {
    return this.prisma.extractionRule.create({ data });
  }

  findRuleById(id: string): Promise<ExtractionRule | null> {
    return this.prisma.extractionRule.findUnique({ where: { id } });
  }

  listRules(workspaceId: string, status?: PrismaRuleStatus): Promise<ExtractionRule[]> {
    return this.prisma.extractionRule.findMany({
      where: { workspaceId, ...(status ? { status } : {}) },
      orderBy: { createdAt: 'desc' },
    });
  }

  updateRule(id: string, data: Prisma.ExtractionRuleUpdateInput): Promise<ExtractionRule> {
    return this.prisma.extractionRule.update({ where: { id }, data });
  }

  archiveRule(id: string): Promise<ExtractionRule> {
    return this.prisma.extractionRule.update({
      where: { id },
      data: { status: 'archived' },
    });
  }

  // ─── extraction_runs ──────────────────────────────────────────────

  createRun(data: Prisma.ExtractionRunUncheckedCreateInput): Promise<ExtractionRun> {
    return this.prisma.extractionRun.create({ data });
  }

  findRunById(id: string): Promise<ExtractionRun | null> {
    return this.prisma.extractionRun.findUnique({ where: { id } });
  }

  updateRun(id: string, data: Prisma.ExtractionRunUpdateInput): Promise<ExtractionRun> {
    return this.prisma.extractionRun.update({ where: { id }, data });
  }

  listRunsForRule(ruleId: string, limit: number): Promise<ExtractionRun[]> {
    return this.prisma.extractionRun.findMany({
      where: { ruleId },
      orderBy: { startedAt: 'desc' },
      take: limit,
    });
  }

  listRunsForEmail(rawEmailId: string): Promise<ExtractionRun[]> {
    return this.prisma.extractionRun.findMany({
      where: { rawEmailId },
      orderBy: { startedAt: 'desc' },
    });
  }

  /** Mark a run cancelled if (and only if) it is still queued/running. */
  cancelRun(id: string): Promise<Prisma.BatchPayload> {
    return this.prisma.extractionRun.updateMany({
      where: { id, status: { in: ['queued', 'running'] satisfies PrismaRunStatus[] } },
      data: { status: 'cancelled', completedAt: new Date() },
    });
  }
}
