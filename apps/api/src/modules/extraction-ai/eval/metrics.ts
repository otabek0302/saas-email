import type { ExtractedFields } from '@promptlab/types';

/**
 * S10 EXTRACTION-AI — eval metrics (TASK-083).
 *
 * Field-by-field comparison. Used by the eval harness runner to score a
 * proposed prompt + model combination against a gold-label corpus before
 * promoting it to production.
 *
 * "Exact match" semantics:
 *   - strings: case-insensitive trim equality
 *   - numbers: |actual - expected| / max(1, expected) ≤ 0.01 (1% tolerance)
 *   - enums: strict equality
 *   - dates: same calendar day in UTC
 *   - attachments: filename set equality (URL changes don't break match)
 */

export type GoldExample = {
  id: string;
  emailFixture: string; // path under tests/fixtures/emails/
  expected: ExtractedFields;
};

export type EvalRow = {
  exampleId: string;
  perField: Record<keyof ExtractedFields, boolean>;
  fieldAccuracy: number; // 0..1
  overallConfidence: number; // model's reported confidence (min)
  costCents: number;
  latencyMs: number;
};

export interface EvalReport {
  ranAt: string;
  model: string;
  totalExamples: number;
  rows: EvalRow[];
  aggregate: {
    fieldAccuracy: number; // mean across examples
    perFieldAccuracy: Record<keyof ExtractedFields, number>;
    p50LatencyMs: number;
    p95LatencyMs: number;
    totalCostCents: number;
  };
}

const NUMERIC_TOLERANCE = 0.01;

export function fieldMatches<K extends keyof ExtractedFields>(
  key: K,
  actual: ExtractedFields[K],
  expected: ExtractedFields[K],
): boolean {
  if (actual == null && expected == null) return true;
  if (actual == null || expected == null) return false;

  if (key === 'date_received') {
    return new Date(actual as string).toUTCString().slice(0, 16) ===
      new Date(expected as string).toUTCString().slice(0, 16);
  }

  if (key === 'attachments') {
    const aNames = new Set((actual as Array<{ filename: string }>).map((a) => a.filename));
    const eNames = new Set((expected as Array<{ filename: string }>).map((a) => a.filename));
    if (aNames.size !== eNames.size) return false;
    for (const n of aNames) if (!eNames.has(n)) return false;
    return true;
  }

  if (typeof actual === 'number' && typeof expected === 'number') {
    return Math.abs(actual - expected) / Math.max(1, Math.abs(expected)) <= NUMERIC_TOLERANCE;
  }

  if (typeof actual === 'string' && typeof expected === 'string') {
    return actual.trim().toLowerCase() === expected.trim().toLowerCase();
  }

  return actual === expected;
}

export function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx]!;
}
