import { Module } from '@nestjs/common';
import { ExtractionRulesController, ExtractionRunsController } from './handlers.js';
import { ExtractionRepository } from './repository.js';
import { ExtractionService } from './service.js';
import { CostCapService } from './cost-cap.service.js';
import { ReparseService } from './reparse.service.js';
import { ConfidenceCalculator } from './confidence.calculator.js';
import { AiParseProcessor } from './ai-parse.processor.js';
import { GeminiAdapter } from './adapters/gemini.adapter.js';
import { EvalRunner } from './eval/runner.js';
import { EXTRACTION_PORT, localExtractionAdapter } from './adapters/local.js';

/**
 * S10 EXTRACTION-AI-SERVICE — NestJS module.
 *
 * Single provider: Google Gemini (free 1500 req/day tier).
 * Falls back to deterministic mock JSON when GEMINI_API_KEY is empty
 * (handled inside GeminiAdapter via LLM_PROVIDER=stub or missing key).
 *
 * OpenAI / Anthropic adapters were removed — both require paid API
 * access. If you ever need them back, recreate the adapter file
 * implementing LlmClient from adapters/types.ts and register here.
 */
@Module({
  controllers: [ExtractionRulesController, ExtractionRunsController],
  providers: [
    ExtractionRepository,
    CostCapService,
    ReparseService,
    ConfidenceCalculator,
    GeminiAdapter,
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
export class ExtractionAiModule {}
