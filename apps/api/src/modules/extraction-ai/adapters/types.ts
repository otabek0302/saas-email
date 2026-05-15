import type { UserPromptInput } from '../prompts/user-prompt.js';

/**
 * S10 EXTRACTION-AI — LLM adapter contract.
 *
 * The GeminiAdapter implements this interface. Decoupled from the SDK
 * so the rest of the pipeline (confidence, cost-cap, DB writes) treats
 * the provider as a black box.
 */

export interface LlmCallResult {
  /** Raw JSON returned by the model, pre-schema-validation. */
  raw: unknown;
  tokensIn: number;
  tokensOut: number;
  latencyMs: number;
  modelVersion: string;
  /** USD micro-cents (1/10000 USD). Rounded into Subscription.cost_cents. */
  costCents: number;
}

export interface LlmClient {
  parse(input: UserPromptInput): Promise<LlmCallResult>;
  meta(): { provider: string; promptVersion: string; userPromptVersion: string };
}
