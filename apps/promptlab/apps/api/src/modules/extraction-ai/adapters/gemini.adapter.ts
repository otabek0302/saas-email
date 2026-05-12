import { Injectable, Logger } from '@nestjs/common';
import { SYSTEM_PROMPT, SYSTEM_PROMPT_VERSION } from '../prompts/system-prompt.js';
import { buildUserPrompt, type UserPromptInput } from '../prompts/user-prompt.js';
import type { LlmCallResult, LlmClient } from './openai.adapter.js';

/**
 * S10 EXTRACTION-AI — Google Gemini adapter (free tier).
 *
 * Uses the generative-language REST API directly (no SDK needed).
 *   POST https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent?key={GEMINI_API_KEY}
 *
 * Free tier (as of late 2025):
 *   • gemini-2.0-flash    — 15 RPM, 1,500 req/day
 *   • gemini-1.5-flash-8b — 15 RPM, 1,500 req/day
 *
 * No card required. Get a key at https://aistudio.google.com.
 *
 * Returns the same LlmCallResult shape as OpenAIAdapter so the rest of
 * the pipeline (confidence, cost-cap, DB writes) treats all providers
 * identically.
 *
 * If GEMINI_API_KEY is missing, throws BadRequest('GEMINI_KEY_MISSING')
 * so the LLM_PROVIDER router can fall back to the stub.
 */
@Injectable()
export class GeminiAdapter implements LlmClient {
  private readonly logger = new Logger(GeminiAdapter.name);
  private readonly endpoint = 'https://generativelanguage.googleapis.com/v1beta/models';

  async parse(input: UserPromptInput): Promise<LlmCallResult> {
    const apiKey = process.env['GEMINI_API_KEY'] ?? '';
    const model = process.env['GEMINI_MODEL'] ?? 'gemini-2.0-flash';
    if (!apiKey) {
      throw new Error('GEMINI_KEY_MISSING');
    }

    const userPrompt = buildUserPrompt(input);
    const url = `${this.endpoint}/${model}:generateContent?key=${apiKey}`;

    // Gemini accepts a JSON-schema-shaped response via responseMimeType +
    // responseSchema. We embed the system prompt as the first user-turn
    // since Gemini doesn't have a system-role field on free tier.
    const body = {
      contents: [
        {
          role: 'user',
          parts: [{ text: `${SYSTEM_PROMPT}\n\n${userPrompt}` }],
        },
      ],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0,
        maxOutputTokens: 1500,
      },
    };

    const t0 = Date.now();
    let resp: Response;
    try {
      resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    } catch (err) {
      throw new Error(`GEMINI_NETWORK: ${(err as Error).message}`);
    }
    const latencyMs = Date.now() - t0;

    if (!resp.ok) {
      const text = await resp.text().catch(() => '<unreadable>');
      throw new Error(`GEMINI_HTTP_${resp.status}: ${text.slice(0, 200)}`);
    }

    const payload = (await resp.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
    };

    const text = payload.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    if (!text) {
      throw new Error('GEMINI_EMPTY_RESPONSE');
    }

    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch (err) {
      throw new Error(`GEMINI_INVALID_JSON: ${(err as Error).message}`);
    }

    const tokensIn = payload.usageMetadata?.promptTokenCount ?? 0;
    const tokensOut = payload.usageMetadata?.candidatesTokenCount ?? 0;

    // Gemini-2.0-flash free tier has $0 cost. Track as 0 for accounting.
    // If you switch to a paid Gemini SKU later, plug the rate here.
    const costCents = 0;

    this.logger.log(
      `Gemini ${model} parsed in ${latencyMs}ms (in=${tokensIn} out=${tokensOut}, prompt v${SYSTEM_PROMPT_VERSION})`,
    );

    return { raw, tokensIn, tokensOut, latencyMs, modelVersion: model, costCents };
  }

  meta(): { provider: 'gemini'; promptVersion: string; userPromptVersion: string } {
    return {
      provider: 'gemini',
      promptVersion: SYSTEM_PROMPT_VERSION,
      userPromptVersion: SYSTEM_PROMPT_VERSION,
    };
  }
}
