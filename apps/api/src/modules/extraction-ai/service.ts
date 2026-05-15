import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type {
  ExtractionPort,
  ExtractionRunSnapshot,
} from '@promptlab/ports/extraction.js';
import type { LlmProvider } from '@promptlab/types';
import type {
  ExtractionRun,
  ExtractionRunStatus as PrismaRunStatus,
  LlmProvider as PrismaLlmProvider,
} from '@prisma/client';
import { ExtractionRepository } from './repository.js';
import { CostCapService } from './cost-cap.service.js';
import { ReparseService } from './reparse.service.js';
import { AiParseProcessor } from './ai-parse.processor.js';
import { GeminiAdapter } from './adapters/gemini.adapter.js';

export interface CreateRuleInput {
  workspaceId: string;
  userId: string;
  name: string;
  dataTypes: string[];
  filters: Record<string, unknown>;
  bodyConsentAt?: Date | null;
}

export interface RunRuleInput {
  ruleId: string;
  /** Optional set of email IDs to limit the run to. */
  rawEmailIds?: string[];
}

/**
 * S10 EXTRACTION-AI-SERVICE — concrete implementation of ExtractionPort.
 *
 * Orchestrates: rules CRUD, run enqueue, re-parse, cost cap, and the AI
 * parse processor. Writes its own extraction_runs rows; routes the parsed
 * result to S11 via DataPort (compose-root injects).
 *
 * Worker spec §4 contract:
 *   - Cost cap checked BEFORE queue dispatch (CostCapService)
 *   - Per-field confidence + auto-confirm threshold drive S11 record status
 *   - Re-parse creates a NEW extraction_runs row, never mutates the old one
 *   - Malformed JSON → 1 retry then fail (AiParseProcessor.callWithRetry)
 */
@Injectable()
export class ExtractionService implements ExtractionPort {
  private readonly logger = new Logger(ExtractionService.name);

  constructor(
    private readonly repo: ExtractionRepository,
    private readonly costCap: CostCapService,
    private readonly reparseService: ReparseService,
    private readonly processor: AiParseProcessor,
    private readonly gemini: GeminiAdapter,
    private readonly events: EventEmitter2,
  ) {}

  // ─── ExtractionPort surface ──────────────────────────────────────

  async enqueue(rawEmailId: string): Promise<{ runId: string }> {
    // TODO(TASK-081): real call path —
    //   1. Look up workspaceId via SyncPort.getRawEmailMeta(rawEmailId)
    //   2. Look up plan + seatCount via WorkspacePort
    //   3. Look up provider preference (workspace.llmProvider)
    //   4. assertWithinCap()
    //   5. createRun({ status: 'queued' })
    //   6. queue.add('ai-parse', payload)
    // Stub returns a freshly-created row without dispatch.
    this.logger.warn(`enqueue stub for raw_email=${rawEmailId}`);
    const provider: PrismaLlmProvider = 'gemini_flash';
    const run = await this.repo.createRun({
      workspaceId: '00000000-0000-0000-0000-000000000000',
      rawEmailId,
      provider,
      modelVersion: this.gemini.meta().promptVersion,
      status: 'queued',
    });
    return { runId: run.id };
  }

  async reparse(recordId: string): Promise<{ runId: string }> {
    // TODO(TASK-082): look up prior runId via DataPort.getRecord(recordId).
    // Stub uses recordId as the prior runId so the flow compiles end-to-end.
    const provider: PrismaLlmProvider = 'gemini_flash';
    const out = await this.reparseService.createReparseRun({
      priorRunId: recordId,
      provider,
      modelVersion: this.gemini.meta().promptVersion,
    });
    return { runId: out.runId };
  }

  async getRun(id: string): Promise<ExtractionRunSnapshot | null> {
    const row = await this.repo.findRunById(id);
    return row ? this.toPortSnapshot(row) : null;
  }

  async monthlyCost(workspaceId: string): Promise<number> {
    return this.costCap.monthlyCostCents(workspaceId);
  }

  // ─── Rule CRUD (handlers consume these) ──────────────────────────

  createRule(input: CreateRuleInput) {
    return this.repo.createRule({
      workspaceId: input.workspaceId,
      userId: input.userId,
      name: input.name,
      dataTypes: input.dataTypes,
      filters: input.filters as never,
      ...(input.bodyConsentAt ? { bodyConsentAt: input.bodyConsentAt } : {}),
    });
  }

  listRules(workspaceId: string) {
    return this.repo.listRules(workspaceId, 'active');
  }

  async getRule(id: string) {
    const rule = await this.repo.findRuleById(id);
    if (!rule) throw new NotFoundException({ code: 'RULE_NOT_FOUND', message: 'Rule not found' });
    return rule;
  }

  async updateRule(id: string, patch: { name?: string; filters?: Record<string, unknown> }) {
    await this.getRule(id);
    return this.repo.updateRule(id, {
      ...(patch.name ? { name: patch.name } : {}),
      ...(patch.filters ? { filters: patch.filters as never, version: { increment: 1 } } : {}),
    });
  }

  async archiveRule(id: string) {
    await this.getRule(id);
    return this.repo.archiveRule(id);
  }

  // ─── Preview + Run (TASK-081) ───────────────────────────────────

  async previewRule(input: { ruleId: string; sampleSize: number }) {
    // TODO(TASK-081): use ConnectorPort + SyncPort to dry-run the rule
    // against the most recent N emails and return matched count + sample.
    return { ruleId: input.ruleId, matched: 0, sample: [] as Array<{ rawEmailId: string }> };
  }

  async runRule(input: RunRuleInput): Promise<{ enqueued: number }> {
    // TODO(TASK-081): expand `input.rawEmailIds` → cap check per id → enqueue.
    //
    // Auto-parse-on-sync (the SYNC_EVENTS.COMPLETED fanout) is owned by
    // AiParseProcessor.onSyncCompleted — separate concern from this
    // user-defined extraction-rules path. When TASK-081 lands here:
    //   1. expand `rawEmailIds` (or query via SyncPort.listForRule()).
    //   2. for each, await this.costCap.assertWithinCap({...}).
    //   3. await this.repo.createRun({...status:'queued'}).
    //   4. await this.aiParseQueue.add('parse', { rawEmailId, workspaceId, runId }).
    // Return `{ enqueued: queued.length }` once that's wired.
    this.logger.log(`runRule stub (TASK-081): rule=${input.ruleId}`);
    return { enqueued: 0 };
  }

  async listRunsForRule(ruleId: string, limit = 50) {
    return this.repo.listRunsForRule(ruleId, limit);
  }

  async cancelRun(id: string) {
    const result = await this.repo.cancelRun(id);
    if (result.count === 0) {
      throw new NotFoundException({
        code: 'RUN_NOT_CANCELLABLE',
        message: 'Run is already terminal or does not exist',
      });
    }
    return { cancelled: true };
  }

  // ─── helpers ─────────────────────────────────────────────────────

  private toPortSnapshot(row: ExtractionRun): ExtractionRunSnapshot {
    return {
      id: row.id,
      workspaceId: row.workspaceId,
      rawEmailId: row.rawEmailId,
      provider: row.provider as ExtractionRunSnapshot['provider'],
      status: this.statusFromPrisma(row.status),
      costCents: row.costCents,
      tokensIn: row.tokensIn,
      tokensOut: row.tokensOut,
      latencyMs: row.latencyMs,
    };
  }

  private statusFromPrisma(s: PrismaRunStatus): ExtractionRunSnapshot['status'] {
    return s as ExtractionRunSnapshot['status'];
  }
}
