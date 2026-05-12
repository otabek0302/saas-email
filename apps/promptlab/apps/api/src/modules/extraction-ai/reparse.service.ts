import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { LlmProvider as PrismaLlmProvider } from '@prisma/client';
import { ExtractionRepository } from './repository.js';

/**
 * S10 EXTRACTION-AI — re-parse coordinator.
 *
 * Re-parse creates a NEW extraction_runs row that references the same
 * raw_email. The resulting record may flip back to needs-review if the new
 * confidence drops below the workspace threshold (worker spec §4).
 *
 * This service handles the run-row creation half; queue dispatch lives in
 * service.ts which calls the AiParseProcessor. The actual record update
 * routes through DataPort.writeExtractedRecord — we never touch S11 tables.
 */
@Injectable()
export class ReparseService {
  private readonly logger = new Logger(ReparseService.name);

  constructor(private readonly repo: ExtractionRepository) {}

  /**
   * Creates a queued run row tied to the SAME raw_email as `priorRunId`.
   * Returns the new run id so the queue dispatcher can enqueue it.
   */
  async createReparseRun(input: {
    priorRunId: string;
    provider: PrismaLlmProvider;
    modelVersion: string;
  }): Promise<{ runId: string; rawEmailId: string; workspaceId: string }> {
    const prior = await this.repo.findRunById(input.priorRunId);
    if (!prior) {
      throw new NotFoundException({
        code: 'EXTRACTION_RUN_NOT_FOUND',
        message: `Prior extraction run ${input.priorRunId} not found`,
      });
    }

    const run = await this.repo.createRun({
      workspaceId: prior.workspaceId,
      ruleId: prior.ruleId,
      ruleVersion: prior.ruleVersion,
      rawEmailId: prior.rawEmailId,
      provider: input.provider,
      modelVersion: input.modelVersion,
      status: 'queued',
    });

    this.logger.log(`reparse queued: priorRun=${prior.id} newRun=${run.id} email=${prior.rawEmailId}`);
    return { runId: run.id, rawEmailId: run.rawEmailId, workspaceId: run.workspaceId };
  }
}
