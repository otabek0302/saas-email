import { Module } from '@nestjs/common';
import { ExtractionRulesController, ExtractionRunsController } from './handlers.js';
import { ExtractionRepository } from './repository.js';
import { ExtractionService } from './service.js';
import { CostCapService } from './cost-cap.service.js';
import { ReparseService } from './reparse.service.js';
import { ConfidenceCalculator } from './confidence.calculator.js';
import { AiParseProcessor } from './ai-parse.processor.js';
import { OpenAIAdapter } from './adapters/openai.adapter.js';
import { AnthropicAdapter } from './adapters/anthropic.adapter.js';
import { GeminiAdapter } from './adapters/gemini.adapter.js';
import { EvalRunner } from './eval/runner.js';
import { EXTRACTION_PORT, localExtractionAdapter } from './adapters/local.js';

/**
 * S10 EXTRACTION-AI-SERVICE — NestJS module.
 *
 * Exports:
 *   - ExtractionService: bound directly (within-module use)
 *   - EXTRACTION_PORT: bound via local adapter for sibling modules
 *     (S9 enqueues on raw_email.received, S11 calls reparse, S13 reads
 *     monthly cost).
 *
 * Heavy stubs:
 *   - OpenAIAdapter / AnthropicAdapter return mock structured JSON
 *     (TASK-080 wires the real SDKs).
 *   - AiParseProcessor is defined but not registered with BullMQ yet
 *     (TASK-081 adds `@Processor('ai-parse')` + `BullModule.registerQueue`).
 */
@Module({
  controllers: [ExtractionRulesController, ExtractionRunsController],
  providers: [
    ExtractionRepository,
    CostCapService,
    ReparseService,
    ConfidenceCalculator,
    OpenAIAdapter,
    AnthropicAdapter,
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
