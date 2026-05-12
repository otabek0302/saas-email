import { Injectable, Logger } from '@nestjs/common';
import type { ExtractedFields } from '@promptlab/types';
import { OpenAIAdapter } from '../adapters/openai.adapter.js';
import { AnthropicAdapter } from '../adapters/anthropic.adapter.js';
import { ConfidenceCalculator } from '../confidence.calculator.js';
import {
  fieldMatches,
  percentile,
  type EvalReport,
  type EvalRow,
  type GoldExample,
} from './metrics.js';

const FIELDS: Array<keyof ExtractedFields> = [
  'date_received',
  'supplier',
  'product_or_sku',
  'quantity',
  'unit_price',
  'total',
  'currency',
  'delivery_type',
  'lead_time',
  'payment_terms',
  'payment_method',
  'attachments',
];

/**
 * S10 EXTRACTION-AI — eval harness skeleton (TASK-083).
 *
 * Runs the current prompt + model against a corpus of gold-label examples.
 * Used as a pre-promotion gate when bumping SYSTEM_PROMPT_VERSION.
 *
 * NOT wired to a CLI or CI yet (TASK-083). Today it's a programmatic API
 * the team can call from a script:
 *
 *   const runner = new EvalRunner(openai, anthropic, confidence);
 *   const report = await runner.run(corpus, 'openai-gpt4o-mini');
 *   console.log(report.aggregate);
 */
@Injectable()
export class EvalRunner {
  private readonly logger = new Logger(EvalRunner.name);

  constructor(
    private readonly openai: OpenAIAdapter,
    private readonly anthropic: AnthropicAdapter,
    private readonly confidence: ConfidenceCalculator,
  ) {}

  async run(
    corpus: GoldExample[],
    model: 'openai-gpt4o-mini' | 'claude-haiku-4-5',
  ): Promise<EvalReport> {
    const adapter = model === 'openai-gpt4o-mini' ? this.openai : this.anthropic;
    const rows: EvalRow[] = [];

    for (const example of corpus) {
      // TODO(TASK-083): load `example.emailFixture` from
      //   tests/fixtures/emails/<id>.eml — parse the MIME body.
      // For the skeleton we synthesize the input from the expected fields.
      const result = await adapter.parse({
        subject: '(eval-fixture)',
        fromEmail: `${example.expected.supplier}@eval.local`,
        receivedAt: example.expected.date_received,
        bodyText: '(eval body)',
        attachments: example.expected.attachments,
      });
      const actual = result.raw as ExtractedFields;

      const perField = {} as EvalRow['perField'];
      let hits = 0;
      for (const f of FIELDS) {
        const ok = fieldMatches(f, actual[f], example.expected[f]);
        perField[f] = ok;
        if (ok) hits++;
      }

      rows.push({
        exampleId: example.id,
        perField,
        fieldAccuracy: hits / FIELDS.length,
        overallConfidence: this.confidence.overall(
          this.confidence.normalize((actual.confidence ?? {}) as Record<string, unknown>),
        ),
        costCents: result.costCents,
        latencyMs: result.latencyMs,
      });
    }

    const perFieldAccuracy = FIELDS.reduce(
      (acc, f) => {
        acc[f] = rows.filter((r) => r.perField[f]).length / Math.max(1, rows.length);
        return acc;
      },
      {} as Record<keyof ExtractedFields, number>,
    );
    perFieldAccuracy.confidence = 1; // confidence field is metadata, not scored
    perFieldAccuracy.status = 1;

    return {
      ranAt: new Date().toISOString(),
      model,
      totalExamples: corpus.length,
      rows,
      aggregate: {
        fieldAccuracy:
          rows.reduce((s, r) => s + r.fieldAccuracy, 0) / Math.max(1, rows.length),
        perFieldAccuracy,
        p50LatencyMs: percentile(rows.map((r) => r.latencyMs), 50),
        p95LatencyMs: percentile(rows.map((r) => r.latencyMs), 95),
        totalCostCents: rows.reduce((s, r) => s + r.costCents, 0),
      },
    };
  }
}
