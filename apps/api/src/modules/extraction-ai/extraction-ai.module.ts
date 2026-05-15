import { Module, Logger } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ExtractionRulesController, ExtractionRunsController } from './handlers.js';
import { ExtractionRepository } from './repository.js';
import { ExtractionService } from './service.js';
import { CostCapService } from './cost-cap.service.js';
import { ReparseService } from './reparse.service.js';
import { ConfidenceCalculator } from './confidence.calculator.js';
import { AiParseProcessor } from './ai-parse.processor.js';
import { GeminiAdapter } from './adapters/gemini.adapter.js';
import { GroqAdapter } from './adapters/groq.adapter.js';
import { EvalRunner } from './eval/runner.js';
import { EXTRACTION_PORT, localExtractionAdapter } from './adapters/local.js';

/**
 * S10 EXTRACTION-AI-SERVICE — NestJS module.
 *
 * Pluggable provider via `LLM_PROVIDER` env:
 *   • `groq`    — Llama 3.3 70B on Groq free tier (30 RPM, 14,400 RPD).
 *                 Recommended default — much higher daily quota than Gemini.
 *                 Requires GROQ_API_KEY (https://console.groq.com).
 *   • `gemini`  — Google Gemini 2.0 Flash (15 RPM, 1,500 RPD).
 *                 Requires GEMINI_API_KEY (https://aistudio.google.com).
 *
 * If neither is set the worker just logs and writes a `failed` record per
 * raw_email so the UI still shows the row.
 *
 * Queue: `ai-parse` — one job per raw_email. Enqueued from
 *   - SYNC_EVENTS.COMPLETED listener (auto-parse new emails)
 *   - ExtractionService.reparse (user "Re-parse" button)
 *   - ExtractionService.runRule (TASK-081, user-defined rules)
 */
@Module({
  imports: [BullModule.registerQueue({ name: 'ai-parse' })],
  controllers: [ExtractionRulesController, ExtractionRunsController],
  providers: [
    ExtractionRepository,
    CostCapService,
    ReparseService,
    ConfidenceCalculator,
    // Both adapters are always instantiated so the processor's GeminiAdapter
    // injection works on legacy code paths. The active provider is chosen
    // inside the processor at job-process time based on LLM_PROVIDER env.
    GeminiAdapter,
    GroqAdapter,
    AiParseProcessor,
    EvalRunner,
    ExtractionService,
    {
      provide: EXTRACTION_PORT,
      useFactory: (svc: ExtractionService) => localExtractionAdapter(svc),
      inject: [ExtractionService],
    },
  ],
  exports: [ExtractionService, EXTRACTION_PORT],
})
export class ExtractionAiModule {
  constructor() {
    const provider = (process.env['LLM_PROVIDER'] ?? 'gemini').toLowerCase();
    new Logger(ExtractionAiModule.name).log(`LLM provider: ${provider}`);
  }
}
