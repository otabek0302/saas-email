import { Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { ExtractedFields, LlmProvider } from '@promptlab/types';
import { OpenAIAdapter } from './adapters/openai.adapter.js';
import { AnthropicAdapter } from './adapters/anthropic.adapter.js';
import { ConfidenceCalculator } from './confidence.calculator.js';
import { ExtractionRepository } from './repository.js';
import { EXTRACTION_EVENTS, type RunCompletedPayload, type RunStartedPayload } from './events.js';

export interface AiParseJob {
  runId: string;
  workspaceId: string;
  rawEmailId: string;
  /** Snapshot of workspace.auto_confirm_threshold at enqueue time. */
  autoConfirmThreshold: number;
  /** Pre-fetched body + metadata. Worker does NOT re-query S9. */
  email: {
    subject: string | null;
    fromEmail: string;
    receivedAt: string;
    bodyText: string;
    attachments: Array<{ filename: string; mime: string; size: number; url: string }>;
  };
  provider: LlmProvider;
}

export interface AiParseResult {
  fields: ExtractedFields;
  confidence: Record<string, number>;
  status: 'completed' | 'failed';
}

/**
 * S10 EXTRACTION-AI — BullMQ worker stub.
 *
 * Wired by compose-root via @nestjs/bullmq. We define the processor class
 * only; the actual `@Processor('ai-parse')` decorator + `BullModule.registerQueue`
 * happen in TASK-081 once the queue infra package is ready.
 *
 * Flow:
 *   1. Update run.started, emit RUN_STARTED
 *   2. Call provider adapter (1 retry on malformed JSON, then fail)
 *   3. Normalize confidence
 *   4. Update run.completed, emit RUN_COMPLETED
 *   5. Return result — service.ts forwards to DataPort.writeExtractedRecord
 *
 * Note: we do NOT call DataPort directly from here to keep this processor
 * pure. service.ts owns the cross-module call.
 */
@Injectable()
export class AiParseProcessor {
  private readonly logger = new Logger(AiParseProcessor.name);

  constructor(
    private readonly openai: OpenAIAdapter,
    private readonly anthropic: AnthropicAdapter,
    private readonly confidence: ConfidenceCalculator,
    private readonly repo: ExtractionRepository,
    private readonly events: EventEmitter2,
  ) {}

  /** Entry point invoked by BullMQ once `@Processor` is wired in TASK-081. */
  async process(job: AiParseJob): Promise<AiParseResult> {
    const adapter = job.provider === 'claude-haiku-4-5' ? this.anthropic : this.openai;
    const startedAt = new Date();

    await this.repo.updateRun(job.runId, { status: 'running', startedAt });
    const startedPayload: RunStartedPayload = {
      runId: job.runId,
      workspaceId: job.workspaceId,
      rawEmailId: job.rawEmailId,
      provider: job.provider,
      modelVersion: adapter.meta().promptVersion,
      startedAt: startedAt.toISOString(),
    };
    this.events.emit(EXTRACTION_EVENTS.RUN_STARTED, startedPayload);

    try {
      const result = await this.callWithRetry(adapter, job, 1);
      const fields = result.raw as ExtractedFields;
      const confidence = this.confidence.normalize(
        (fields.confidence ?? {}) as Record<string, unknown>,
      );

      await this.repo.updateRun(job.runId, {
        status: 'completed',
        completedAt: new Date(),
        costCents: result.costCents,
        tokensIn: result.tokensIn,
        tokensOut: result.tokensOut,
        latencyMs: result.latencyMs,
      });

      const completedPayload: RunCompletedPayload = {
        runId: job.runId,
        workspaceId: job.workspaceId,
        rawEmailId: job.rawEmailId,
        provider: job.provider,
        status: 'completed',
        costCents: result.costCents,
        tokensIn: result.tokensIn,
        tokensOut: result.tokensOut,
        latencyMs: result.latencyMs,
        errorText: null,
      };
      this.events.emit(EXTRACTION_EVENTS.RUN_COMPLETED, completedPayload);

      return { fields: { ...fields, confidence }, confidence, status: 'completed' };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      await this.repo.updateRun(job.runId, {
        status: 'failed',
        completedAt: new Date(),
        errorText: message,
      });
      const failedPayload: RunCompletedPayload = {
        runId: job.runId,
        workspaceId: job.workspaceId,
        rawEmailId: job.rawEmailId,
        provider: job.provider,
        status: 'failed',
        costCents: 0,
        tokensIn: 0,
        tokensOut: 0,
        latencyMs: Date.now() - startedAt.getTime(),
        errorText: message,
      };
      this.events.emit(EXTRACTION_EVENTS.RUN_COMPLETED, failedPayload);
      throw err;
    }
  }

  /**
   * Worker spec §4: malformed JSON → 1 retry then fail. We try up to
   * `maxRetries + 1` total calls.
   */
  private async callWithRetry(
    adapter: OpenAIAdapter | AnthropicAdapter,
    job: AiParseJob,
    maxRetries: number,
  ) {
    let lastError: unknown;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const result = await adapter.parse(job.email);
        // TODO(TASK-080): validate `result.raw` against
        //   schemas/extracted-record.schema.json using Ajv. On validation
        //   failure, treat as malformed JSON and retry once.
        return result;
      } catch (err) {
        lastError = err;
        this.logger.warn(`ai-parse attempt ${attempt + 1} failed: ${(err as Error).message}`);
      }
    }
    throw lastError;
  }
}
