import { Injectable, Logger } from '@nestjs/common';
import { SYSTEM_PROMPT, SYSTEM_PROMPT_VERSION } from '../prompts/system-prompt.js';
import { buildUserPrompt, type UserPromptInput } from '../prompts/user-prompt.js';
import type { LlmCallResult, LlmClient } from './types.js';

/**
 * S10 EXTRACTION-AI — Groq adapter (free tier).
 *
 * Uses Groq's OpenAI-compatible chat-completions endpoint:
 *   POST https://api.groq.com/openai/v1/chat/completions
 *
 * Free tier (as of late 2025) — much more generous than Gemini for parsing
 * volume work:
 *   • llama-3.3-70b-versatile  — 30 RPM, 14,400 RPD, 12k TPM
 *   • llama-3.1-8b-instant     — 30 RPM, 14,400 RPD, faster + cheaper
 *
 * No card required. Get a key at https://console.groq.com.
 *
 * Returns the same LlmCallResult shape as GeminiAdapter so the rest of the
 * pipeline (confidence, cost-cap, DB writes) is provider-agnostic. The
 * router in extraction-ai.module picks Groq when LLM_PROVIDER=groq.
 *
 * If GROQ_API_KEY is missing, throws so the LLM_PROVIDER router can fall
 * back to another provider or the stub.
 */
@Injectable()
export class GroqAdapter implements LlmClient {
  private readonly logger = new Logger(GroqAdapter.name);
  private readonly endpoint = 'https://api.groq.com/openai/v1/chat/completions';

  async parse(input: UserPromptInput): Promise<LlmCallResult> {
    const apiKey = process.env['GROQ_API_KEY'] ?? '';
    const model = process.env['GROQ_MODEL'] ?? 'llama-3.3-70b-versatile';
    if (!apiKey) {
      throw new Error('GROQ_KEY_MISSING');
    }

    const userPrompt = buildUserPrompt(input);

    const body = {
      model,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0,
      max_tokens: 1500,
      // Native JSON mode: Groq guarantees a parseable JSON object back.
      response_format: { type: 'json_object' as const },
    };

    const t0 = Date.now();
    let resp: Response;
    try {
      resp = await fetch(this.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(body),
      });
    } catch (err) {
      throw new Error(`GROQ_NETWORK: ${(err as Error).message}`);
    }
    const latencyMs = Date.now() - t0;

    if (!resp.ok) {
      const text = await resp.text().catch(() => '<unreadable>');
      throw new Error(`GROQ_HTTP_${resp.status}: ${text.slice(0, 200)}`);
    }

    const payload = (await resp.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };

    const text = payload.choices?.[0]?.message?.content ?? '';
    if (!text) {
      throw new Error('GROQ_EMPTY_RESPONSE');
    }

    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch (err) {
      throw new Error(`GROQ_INVALID_JSON: ${(err as Error).message}`);
    }

    const tokensIn = payload.usage?.prompt_tokens ?? 0;
    const tokensOut = payload.usage?.completion_tokens ?? 0;

    // Free-tier llama models on Groq cost $0. Track as 0 for accounting.
    // If you upgrade to paid (developer tier), look up the per-1M-token rate.
    const costCents = 0;

    this.logger.log(
      `Groq ${model} parsed in ${latencyMs}ms (in=${tokensIn} out=${tokensOut}, prompt v${SYSTEM_PROMPT_VERSION})`,
    );

    return { raw, tokensIn, tokensOut, latencyMs, modelVersion: model, costCents };
  }

  meta(): { provider: 'groq'; promptVersion: string; userPromptVersion: string } {
    return {
      provider: 'groq',
      promptVersion: SYSTEM_PROMPT_VERSION,
      userPromptVersion: SYSTEM_PROMPT_VERSION,
    };
  }
}
