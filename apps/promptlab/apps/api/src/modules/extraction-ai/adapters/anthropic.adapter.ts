import { Injectable, Logger } from '@nestjs/common';
import type { ExtractedFields } from '@promptlab/types';
import { SYSTEM_PROMPT, SYSTEM_PROMPT_VERSION } from '../prompts/system-prompt.js';
import { buildUserPrompt, type UserPromptInput, USER_PROMPT_VERSION } from '../prompts/user-prompt.js';
import type { LlmCallResult, LlmClient } from './openai.adapter.js';

/**
 * S10 EXTRACTION-AI — Anthropic Claude Haiku 4.5 adapter.
 *
 * Anthropic does not have OpenAI's `json_schema` response_format. The
 * production pattern is `tool_use` with a single forced tool whose
 * `input_schema` is our `extracted-record.schema.json`.
 *
 * Production call shape (TODO TASK-080):
 *
 *   client.messages.create({
 *     model: 'claude-haiku-4-5-20251022',
 *     system: SYSTEM_PROMPT,
 *     messages: [{ role: 'user', content: buildUserPrompt(input) }],
 *     tools: [{
 *       name: 'emit_extracted_record',
 *       description: 'Emit the structured procurement record.',
 *       input_schema: extractedRecordSchema,
 *     }],
 *     tool_choice: { type: 'tool', name: 'emit_extracted_record' },
 *     max_tokens: 1500,
 *     temperature: 0,
 *   });
 *
 * On the response, read `content[0].input` which is the validated JSON.
 *
 * Pricing (2025-Q1, Haiku 4.5): $1.00/1M in, $5.00/1M out — premium over
 * gpt-4o-mini but better accuracy on multilingual procurement emails.
 */
@Injectable()
export class AnthropicAdapter implements LlmClient {
  private readonly logger = new Logger(AnthropicAdapter.name);
  private readonly modelVersion = 'claude-haiku-4-5-20251022';

  async parse(input: UserPromptInput): Promise<LlmCallResult> {
    const _system = SYSTEM_PROMPT;
    const _user = buildUserPrompt(input);

    // TODO(TASK-080): real call to `@anthropic-ai/sdk`.
    // - Validate `process.env.ANTHROPIC_API_KEY` at module init.
    // - Force tool_use; reject if the assistant returns plain text.
    // - On malformed JSON or schema violation: 1 retry then fail.
    // - Map `usage.input_tokens` / `usage.output_tokens` to cost.
    const t0 = Date.now();
    await Promise.resolve();
    const mock: ExtractedFields = {
      status: 'needs-review',
      date_received: input.receivedAt,
      supplier: input.fromEmail.split('@')[1] ?? 'unknown.supplier',
      product_or_sku: 'STUB-SKU-001',
      quantity: 100,
      unit_price: 12.5,
      total: 1250,
      currency: 'USD',
      delivery_type: 'CIF',
      lead_time: '21 days',
      payment_terms: 'Net 30',
      payment_method: 'SWIFT',
      attachments: input.attachments,
      confidence: {
        supplier: 0.96,
        product_or_sku: 0.78,
        quantity: 0.97,
        unit_price: 0.94,
        total: 0.95,
        currency: 0.99,
        delivery_type: 0.9,
        lead_time: 0.72,
        payment_terms: 0.82,
        payment_method: 0.91,
      },
    };
    return {
      raw: mock,
      tokensIn: 800,
      tokensOut: 220,
      latencyMs: Date.now() - t0,
      modelVersion: this.modelVersion,
      costCents: 8, // ~$0.0008 stub
    };
  }

  meta(): { provider: 'claude-haiku-4-5'; promptVersion: string; userPromptVersion: string } {
    return {
      provider: 'claude-haiku-4-5',
      promptVersion: SYSTEM_PROMPT_VERSION,
      userPromptVersion: USER_PROMPT_VERSION,
    };
  }
}
