import { Injectable, Logger } from '@nestjs/common';
import type { ExtractedFields } from '@promptlab/types';
import { SYSTEM_PROMPT, SYSTEM_PROMPT_VERSION } from '../prompts/system-prompt.js';
import { buildUserPrompt, type UserPromptInput, USER_PROMPT_VERSION } from '../prompts/user-prompt.js';

export interface LlmCallResult {
  raw: unknown; // raw JSON returned by the model, pre-validation
  tokensIn: number;
  tokensOut: number;
  latencyMs: number;
  modelVersion: string;
  /** USD micro-cents (1/10000 USD). Stored as `costCents` after rounding. */
  costCents: number;
}

export interface LlmClient {
  parse(input: UserPromptInput): Promise<LlmCallResult>;
}

/**
 * S10 EXTRACTION-AI — OpenAI gpt-4o-mini adapter.
 *
 * Production call shape (TODO TASK-080):
 *
 *   client.chat.completions.create({
 *     model: 'gpt-4o-mini-2024-07-18',
 *     messages: [
 *       { role: 'system', content: SYSTEM_PROMPT },
 *       { role: 'user',   content: buildUserPrompt(input) },
 *     ],
 *     response_format: {
 *       type: 'json_schema',
 *       json_schema: {
 *         name: 'extracted_record',
 *         schema: extractedRecordSchema,
 *         strict: true,
 *       },
 *     },
 *     temperature: 0,
 *     max_tokens: 1500,
 *   });
 *
 * Stubbed to return a deterministic mock structured response that conforms
 * to schemas/extracted-record.schema.json. Lets dependent modules build
 * end-to-end before any real LLM cost is incurred.
 */
@Injectable()
export class OpenAIAdapter implements LlmClient {
  private readonly logger = new Logger(OpenAIAdapter.name);
  private readonly modelVersion = 'gpt-4o-mini-2024-07-18';

  async parse(input: UserPromptInput): Promise<LlmCallResult> {
    const _system = SYSTEM_PROMPT;
    const _user = buildUserPrompt(input);

    // TODO(TASK-080): real call to `openai` SDK.
    // - Validate `process.env.OPENAI_API_KEY` at module init, not per-call.
    // - Pass `extractedRecordSchema` via `response_format.json_schema`.
    // - On malformed JSON or schema violation: 1 retry then fail.
    // - Map `usage.prompt_tokens` / `usage.completion_tokens` to cost.
    //   Pricing (2025-Q1): $0.150/1M in, $0.600/1M out.
    const t0 = Date.now();
    await Promise.resolve(); // keep async signature
    const mock: ExtractedFields = {
      status: 'needs-review',
      date_received: input.receivedAt,
      supplier: input.fromEmail.split('@')[1] ?? 'unknown.supplier',
      product_or_sku: 'STUB-SKU-001',
      quantity: 100,
      unit_price: 12.5,
      total: 1250,
      currency: 'USD',
      delivery_type: 'FOB',
      lead_time: '14 days',
      payment_terms: '30% advance, 70% on BL',
      payment_method: 'T/T',
      attachments: input.attachments,
      confidence: {
        supplier: 0.9,
        product_or_sku: 0.6,
        quantity: 0.95,
        unit_price: 0.92,
        total: 0.95,
        currency: 0.99,
        delivery_type: 0.85,
        lead_time: 0.7,
        payment_terms: 0.8,
        payment_method: 0.9,
      },
    };
    return {
      raw: mock,
      tokensIn: 800,
      tokensOut: 220,
      latencyMs: Date.now() - t0,
      modelVersion: this.modelVersion,
      costCents: 2, // ~$0.0002 stub
    };
  }

  meta(): { provider: 'openai-gpt4o-mini'; promptVersion: string; userPromptVersion: string } {
    return {
      provider: 'openai-gpt4o-mini',
      promptVersion: SYSTEM_PROMPT_VERSION,
      userPromptVersion: USER_PROMPT_VERSION,
    };
  }
}
