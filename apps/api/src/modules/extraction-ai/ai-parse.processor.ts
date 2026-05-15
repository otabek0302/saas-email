import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { OnEvent } from '@nestjs/event-emitter';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Queue, type Job } from 'bullmq';
import type { ExtractedFields, LlmProvider, RecordStatus } from '@promptlab/types';
import { EVENT_NAMES } from '@promptlab/events';
import { PrismaService } from '../../database/prisma.service.js';
import { GeminiAdapter } from './adapters/gemini.adapter.js';
import { GroqAdapter } from './adapters/groq.adapter.js';
import type { LlmClient } from './adapters/types.js';
import { ConfidenceCalculator } from './confidence.calculator.js';
import { ExtractionRepository } from './repository.js';
import { EXTRACTION_EVENTS, type RunCompletedPayload, type RunStartedPayload } from './events.js';
import type { UserPromptInput } from './prompts/user-prompt.js';

/**
 * S10 EXTRACTION-AI — BullMQ `ai-parse` worker.
 *
 * Trigger sources:
 *   1. `@OnEvent(SYNC_EVENTS.COMPLETED)` — listens to S9 sync.backfill +
 *      sync.incremental completions, fans out one job per un-parsed raw_email.
 *   2. `ExtractionService.reparse` (TASK-082) — user "Re-parse" button.
 *   3. `ExtractionService.runRule`  (TASK-081) — user-defined rules.
 *
 * Worker flow (process()):
 *   1. Load raw_email row by id.
 *   2. Build the structured-output prompt and call Gemini.
 *   3. Normalize per-field confidence (clamp to [0, 1]).
 *   4. INSERT extracted_records row (status defaults to `needs_review`).
 *   5. Update extraction_runs row with cost/tokens/latency.
 *   6. Emit RUN_COMPLETED + EXTRACTION_RECORD_CREATED for LiveToast.
 *
 * On any error (network, malformed JSON, schema mismatch):
 *   - Log a warning.
 *   - Persist an extracted_records row with `status='failed'` and
 *     `confidence={}` so the UI shows the email exists but parsing failed.
 *   - Mark the run row as `failed` with error_text.
 *
 * Note: we write directly to `extracted_records` via Prisma per TASK-081
 * spec recap. The cross-module DataPort route is reserved for the
 * reparse-record-status update path (TODO TASK-082).
 */

const AI_PARSE_QUEUE = 'ai-parse';
const SYSTEM_WORKSPACE = '00000000-0000-0000-0000-000000000000';

export interface AiParseJob {
  rawEmailId: string;
  workspaceId: string;
  /** Optional pre-created run id; if absent, the worker creates one. */
  runId?: string;
  /** Snapshot of workspace.auto_confirm_threshold at enqueue time. */
  autoConfirmThreshold?: number;
}

export interface AiParseResult {
  recordId: string;
  runId: string;
  status: 'completed' | 'failed';
  fields: Partial<ExtractedFields>;
  confidence: Record<string, number>;
}

/** Shape of the JSON Gemini is asked to return (worker spec §4 + confidence). */
interface GeminiExtractionOutput {
  supplier: string | null;
  product_sku: string | null;
  quantity: number | null;
  unit_price: number | null;
  total: number | null;
  currency: string | null;
  delivery_type: string | null;
  lead_time: string | null;
  payment_terms: string | null;
  payment_method: string | null;
  confidence?: Record<string, number>;
}

/**
 * Concurrency capped to 1 + 4s post-process sleep ≈ 15 RPM, which fits inside
 * Gemini free-tier rate limit (15 RPM, 1500 RPD). When you upgrade to paid
 * tier, raise `AI_PARSE_CONCURRENCY` env or remove the throttle.
 */
const AI_PARSE_CONCURRENCY = Number(process.env['AI_PARSE_CONCURRENCY'] ?? '1');
const AI_PARSE_POST_DELAY_MS = Number(
  process.env['AI_PARSE_POST_DELAY_MS'] ?? '4000',
);

@Injectable()
@Processor(AI_PARSE_QUEUE, { concurrency: AI_PARSE_CONCURRENCY })
export class AiParseProcessor extends WorkerHost {
  private readonly logger = new Logger(AiParseProcessor.name);

  constructor(
    @InjectQueue(AI_PARSE_QUEUE) private readonly queue: Queue<AiParseJob, AiParseResult>,
    private readonly prisma: PrismaService,
    private readonly gemini: GeminiAdapter,
    private readonly groq: GroqAdapter,
    private readonly confidence: ConfidenceCalculator,
    private readonly repo: ExtractionRepository,
    private readonly events: EventEmitter2,
  ) {
    super();
    this.logger.log(
      `AI parse worker ready (queue=${AI_PARSE_QUEUE}, concurrency=${AI_PARSE_CONCURRENCY}, postDelay=${AI_PARSE_POST_DELAY_MS}ms, provider=${this.providerName()})`,
    );
  }

  /**
   * Pick the configured LLM provider for this parse cycle.
   *
   * Reading env per-job (not per-construction) means a `docker compose
   * restart api` flips the provider with no rebuild.
   */
  private llm(): LlmClient {
    const choice = (process.env['LLM_PROVIDER'] ?? 'gemini').toLowerCase();
    if (choice === 'groq') return this.groq;
    return this.gemini;
  }

  private providerName(): string {
    return (process.env['LLM_PROVIDER'] ?? 'gemini').toLowerCase();
  }

  // ─── Trigger: sync.completed ──────────────────────────────────────
  /**
   * Listens to S9 backfill/incremental completions. Fans out one ai-parse job
   * per raw_email that doesn't yet have an extracted_records row for the
   * given account.
   *
   * Idempotent: re-running the same sync.completed event will skip emails that
   * already have a record. The left-join check is implemented as a NOT IN
   * subquery via Prisma (raw_emails minus rawEmailIds already in
   * extracted_records).
   */
  @OnEvent(EVENT_NAMES.ACCOUNT_SYNC_COMPLETED)
  async onSyncCompleted(payload: {
    jobId?: string;
    accountId: string;
    workspaceId: string;
    type?: 'backfill' | 'incremental';
  }): Promise<void> {
    const { accountId, workspaceId } = payload;
    if (!accountId || !workspaceId) {
      this.logger.warn(`sync.completed missing accountId/workspaceId; skipping fanout`);
      return;
    }

    try {
      const candidates = await this.prisma.rawEmail.findMany({
        where: {
          accountId,
          workspaceId,
          aiParseStatus: { in: ['pending', 'failed'] },
        },
        select: { id: true },
        orderBy: { receivedAt: 'asc' },
        take: 500, // safety cap per sync.completed fanout
      });
      if (candidates.length === 0) {
        this.logger.log(`sync.completed account=${accountId}: no un-parsed emails`);
        return;
      }

      // Left-join check: skip raw_emails that already have a SUCCESSFUL
      // extracted_record. Records carrying `fields.ai_parse_error` are
      // previous failures (Gemini 429 etc.) — we DO want to retry those.
      // We pull the full fields blob and filter in JS instead of writing a
      // JSON-path Prisma filter that's awkward across DB versions.
      const ids = candidates.map((c) => c.id);
      const existing = await this.prisma.extractedRecord.findMany({
        where: { rawEmailId: { in: ids } },
        select: { rawEmailId: true, fields: true },
      });
      const parsedSet = new Set(
        existing
          .filter((r) => {
            const f = (r.fields ?? {}) as Record<string, unknown>;
            return !('ai_parse_error' in f);
          })
          .map((r) => r.rawEmailId),
      );
      const toEnqueue = ids.filter((id) => !parsedSet.has(id));

      this.logger.log(
        `sync.completed account=${accountId}: enqueueing ${toEnqueue.length}/${candidates.length} ai-parse jobs`,
      );

      // Best-effort bulk enqueue. Include a fanout-attempt timestamp in the
      // jobId so re-runs after a provider/config change (e.g. Gemini → Groq)
      // don't get rejected as duplicates by BullMQ. BullMQ disallows `:` so
      // we use `-` separators.
      const attemptId = `${Date.now().toString(36)}`;
      await Promise.all(
        toEnqueue.map((rawEmailId) =>
          this.queue.add(
            'parse',
            { rawEmailId, workspaceId },
            { jobId: `parse-${rawEmailId}-${attemptId}` },
          ),
        ),
      );
    } catch (err) {
      this.logger.error(
        `sync.completed fanout failed (account=${accountId}): ${(err as Error).message}`,
      );
    }
  }

  // ─── BullMQ entry point ───────────────────────────────────────────
  /**
   * BullMQ invokes this for every `ai-parse` job. Returns the AiParseResult
   * which BullMQ persists on the job for callers that want it.
   */
  async process(job: Job<AiParseJob, AiParseResult>): Promise<AiParseResult> {
    const { rawEmailId, workspaceId } = job.data;
    this.logger.log(`process ai-parse job=${job.id} raw_email=${rawEmailId}`);

    // Throttle: sleep at the START of every job so concurrent jobs are forced
    // to serialize through the rate-limit window. Cheaper than per-request
    // limiter library; only needed while we run on Gemini free tier.
    if (AI_PARSE_POST_DELAY_MS > 0) {
      await new Promise((r) => setTimeout(r, AI_PARSE_POST_DELAY_MS));
    }

    const rawEmail = await this.prisma.rawEmail.findUnique({ where: { id: rawEmailId } });
    if (!rawEmail) {
      throw new Error(`RAW_EMAIL_NOT_FOUND: ${rawEmailId}`);
    }

    // Idempotent: drop any prior records for this raw_email BEFORE we run
    // the parse so both success AND failure paths replace cleanly. Earlier
    // the deletion only ran on the success path, which caused failed
    // reparses to stack duplicate placeholder rows.
    await this.prisma.extractedRecord.deleteMany({ where: { rawEmailId } });

    const llm = this.llm();
    // `LlmProvider` is a closed enum upstream — keep `gemini_flash` as the
    // attributable identifier for now even when running Groq. The actual
    // model is captured in modelVersion below.
    const provider: LlmProvider = 'gemini_flash';
    const modelVersion = llm.meta().promptVersion;

    // Create (or reuse) the extraction_runs row so we can attribute cost.
    const run = job.data.runId
      ? await this.repo.findRunById(job.data.runId)
      : await this.repo.createRun({
          workspaceId,
          rawEmailId,
          provider,
          modelVersion,
          status: 'queued',
        });
    if (!run) {
      throw new Error(`EXTRACTION_RUN_NOT_FOUND: ${job.data.runId}`);
    }

    const startedAt = new Date();
    await this.repo.updateRun(run.id, { status: 'running', startedAt });
    const startedPayload: RunStartedPayload = {
      runId: run.id,
      workspaceId,
      rawEmailId,
      provider,
      modelVersion,
      startedAt: startedAt.toISOString(),
    };
    this.events.emit(EXTRACTION_EVENTS.RUN_STARTED, startedPayload);

    try {
      const promptInput = this.toPromptInput(rawEmail);
      const llmResult = await llm.parse(promptInput);
      const parsed = this.coerceGeminiOutput(llmResult.raw);

      const confidence = this.confidence.normalize(
        (parsed.confidence ?? {}) as Record<string, unknown>,
      );

      const fields = this.toExtractedFields(parsed, rawEmail, confidence);

      const record = await this.prisma.extractedRecord.create({
        data: {
          workspaceId,
          rawEmailId,
          extractionRunId: run.id,
          status: 'needs_review',
          fields: fields as unknown as Parameters<
            typeof this.prisma.extractedRecord.create
          >[0]['data']['fields'],
          confidence: confidence as unknown as Parameters<
            typeof this.prisma.extractedRecord.create
          >[0]['data']['confidence'],
        },
      });

      // Flip raw_email status so we don't re-parse on the next sync.completed.
      await this.prisma.rawEmail.update({
        where: { id: rawEmailId },
        data: { aiParseStatus: 'parsed' },
      });

      const completedAt = new Date();
      await this.repo.updateRun(run.id, {
        status: 'completed',
        completedAt,
        costCents: llmResult.costCents,
        tokensIn: llmResult.tokensIn,
        tokensOut: llmResult.tokensOut,
        latencyMs: llmResult.latencyMs,
      });

      const completedPayload: RunCompletedPayload = {
        runId: run.id,
        workspaceId,
        rawEmailId,
        provider,
        status: 'completed',
        costCents: llmResult.costCents,
        tokensIn: llmResult.tokensIn,
        tokensOut: llmResult.tokensOut,
        latencyMs: llmResult.latencyMs,
        errorText: null,
      };
      this.events.emit(EXTRACTION_EVENTS.RUN_COMPLETED, completedPayload);

      this.events.emit(EVENT_NAMES.EXTRACTION_RECORD_CREATED, {
        recordId: record.id,
        workspaceId,
        rawEmailId,
        supplier: fields.supplier ?? null,
        status: 'needs-review' satisfies RecordStatus,
      });

      return {
        recordId: record.id,
        runId: run.id,
        status: 'completed',
        fields,
        confidence,
      };
    } catch (err) {
      return this.handleFailure({
        err,
        runId: run.id,
        rawEmail,
        workspaceId,
        startedAt,
        provider,
      });
    }
  }

  // ─── Helpers ──────────────────────────────────────────────────────

  private async handleFailure(input: {
    err: unknown;
    runId: string;
    rawEmail: { id: string; attachments: unknown; receivedAt: Date };
    workspaceId: string;
    startedAt: Date;
    provider: LlmProvider;
  }): Promise<AiParseResult> {
    const message = input.err instanceof Error ? input.err.message : 'Unknown error';
    this.logger.warn(`ai-parse failed for raw_email=${input.rawEmail.id}: ${message}`);

    const latencyMs = Date.now() - input.startedAt.getTime();
    await this.repo.updateRun(input.runId, {
      status: 'failed',
      completedAt: new Date(),
      errorText: message,
      latencyMs,
    });

    // Surface the failure in the UI: write a record with status=failed (the
    // schema only models needs_review/confirmed/rejected, so we use
    // needs_review + empty confidence as the "failed" affordance; the
    // front-end renders confidence={} as "AI parse failed — review manually").
    let recordId = '';
    try {
      const record = await this.prisma.extractedRecord.create({
        data: {
          workspaceId: input.workspaceId,
          rawEmailId: input.rawEmail.id,
          extractionRunId: input.runId,
          status: 'needs_review',
          fields: { ai_parse_error: message } as unknown as Parameters<
            typeof this.prisma.extractedRecord.create
          >[0]['data']['fields'],
          confidence: {} as unknown as Parameters<
            typeof this.prisma.extractedRecord.create
          >[0]['data']['confidence'],
        },
      });
      recordId = record.id;
    } catch (insertErr) {
      this.logger.error(
        `failed to write failure record for raw_email=${input.rawEmail.id}: ${(insertErr as Error).message}`,
      );
    }

    await this.prisma.rawEmail
      .update({
        where: { id: input.rawEmail.id },
        data: { aiParseStatus: 'failed' },
      })
      .catch(() => undefined);

    const failedPayload: RunCompletedPayload = {
      runId: input.runId,
      workspaceId: input.workspaceId,
      rawEmailId: input.rawEmail.id,
      provider: input.provider,
      status: 'failed',
      costCents: 0,
      tokensIn: 0,
      tokensOut: 0,
      latencyMs,
      errorText: message,
    };
    this.events.emit(EXTRACTION_EVENTS.RUN_COMPLETED, failedPayload);

    return {
      recordId,
      runId: input.runId,
      status: 'failed',
      fields: {},
      confidence: {},
    };
  }

  private toPromptInput(rawEmail: {
    subject: string | null;
    fromEmail: string;
    receivedAt: Date;
    bodyTextEncrypted: Buffer | null;
    attachments: unknown;
  }): UserPromptInput {
    // body_text_encrypted decryption happens in S9 sync — here we already
    // have the buffer. For now we treat it as utf-8 plaintext when the
    // encryption-at-rest key is the stub (dev). Production decryption lands
    // with TASK-073.
    const bodyText = rawEmail.bodyTextEncrypted
      ? rawEmail.bodyTextEncrypted.toString('utf-8')
      : '';
    const attachments = this.coerceAttachments(rawEmail.attachments);
    return {
      subject: rawEmail.subject,
      fromEmail: rawEmail.fromEmail,
      receivedAt: rawEmail.receivedAt.toISOString(),
      bodyText,
      attachments,
    };
  }

  private coerceAttachments(
    raw: unknown,
  ): Array<{ filename: string; mime: string; size: number; url: string }> {
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((a): a is Record<string, unknown> => typeof a === 'object' && a !== null)
      .map((a) => ({
        filename: typeof a['filename'] === 'string' ? a['filename'] : '(unknown)',
        mime: typeof a['mime'] === 'string' ? a['mime'] : 'application/octet-stream',
        size: typeof a['size'] === 'number' ? a['size'] : 0,
        url:
          typeof a['url'] === 'string'
            ? a['url']
            : typeof a['cloudinary_url'] === 'string'
              ? (a['cloudinary_url'] as string)
              : '',
      }));
  }

  /**
   * Defensive coercion: Gemini occasionally returns the JSON wrapped in
   * markdown fences or with non-numeric numeric fields. We accept either
   * the spec shape OR a near-miss and normalize.
   */
  private coerceGeminiOutput(raw: unknown): GeminiExtractionOutput {
    let parsed: Record<string, unknown> = {};
    if (raw && typeof raw === 'object') {
      parsed = raw as Record<string, unknown>;
    } else if (typeof raw === 'string') {
      try {
        parsed = JSON.parse(raw) as Record<string, unknown>;
      } catch {
        throw new Error('GEMINI_OUTPUT_NOT_JSON');
      }
    } else {
      throw new Error('GEMINI_OUTPUT_NOT_OBJECT');
    }

    const num = (v: unknown): number | null => {
      if (typeof v === 'number' && Number.isFinite(v)) return v;
      if (typeof v === 'string') {
        const n = Number(v.replace(/[^0-9.\-]/g, ''));
        return Number.isFinite(n) ? n : null;
      }
      return null;
    };
    const str = (v: unknown): string | null =>
      typeof v === 'string' && v.trim() ? v.trim() : null;

    // Some prompts return `product_or_sku` (matches the SYSTEM_PROMPT
    // column name), some return `product_sku` (the spec recap key). Accept
    // both so this worker survives prompt-version drift.
    const productSku = str(parsed['product_sku'] ?? parsed['product_or_sku']);

    const confidenceRaw = parsed['confidence'];
    const confidence =
      confidenceRaw && typeof confidenceRaw === 'object'
        ? (confidenceRaw as Record<string, number>)
        : {};

    return {
      supplier: str(parsed['supplier']),
      product_sku: productSku,
      quantity: num(parsed['quantity']),
      unit_price: num(parsed['unit_price']),
      total: num(parsed['total']),
      currency: str(parsed['currency']),
      delivery_type: str(parsed['delivery_type']),
      lead_time: str(parsed['lead_time']),
      payment_terms: str(parsed['payment_terms']),
      payment_method: str(parsed['payment_method']),
      confidence,
    };
  }

  private toExtractedFields(
    parsed: GeminiExtractionOutput,
    rawEmail: { receivedAt: Date; attachments: unknown },
    confidence: Record<string, number>,
  ): ExtractedFields {
    const attachments = this.coerceAttachments(rawEmail.attachments);
    return {
      // ExtractedFields.status uses kebab-case (web/UI convention);
      // Prisma's RecordStatus enum is snake_case. Conversions happen at
      // the boundary (S11 handlers map enum → kebab and back).
      status: 'needs-review',
      date_received: rawEmail.receivedAt.toISOString(),
      supplier: parsed.supplier ?? '',
      // TODO(SCHEMA): ExtractedFields uses `product_or_sku`; the task recap
      // names the column `product_sku`. We map the Gemini key onto the
      // canonical type to keep S11 / web in sync.
      product_or_sku: parsed.product_sku ?? '',
      quantity: parsed.quantity,
      unit_price: parsed.unit_price,
      total: parsed.total,
      currency: parsed.currency,
      delivery_type: parsed.delivery_type as ExtractedFields['delivery_type'],
      lead_time: parsed.lead_time,
      payment_terms: parsed.payment_terms,
      payment_method: parsed.payment_method as ExtractedFields['payment_method'],
      attachments,
      confidence,
    };
  }

  // Re-export the queue name so service.ts can enqueue without re-hardcoding.
  static readonly QUEUE_NAME = AI_PARSE_QUEUE;
}

export { AI_PARSE_QUEUE, SYSTEM_WORKSPACE };
