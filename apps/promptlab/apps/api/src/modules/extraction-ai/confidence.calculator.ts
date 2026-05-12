import { Injectable } from '@nestjs/common';
import type { ExtractedFields } from '@promptlab/types';

const REQUIRED_FIELDS: Array<keyof ExtractedFields> = [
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
];

/**
 * S10 EXTRACTION-AI — confidence normalization.
 *
 * The LLM returns a confidence map but we cannot trust its shape blindly:
 *   - missing keys default to 0
 *   - values outside [0, 1] are clamped
 *   - non-numbers default to 0
 *
 * Worker spec §4: per-field confidence drives auto-confirm. A garbage
 * confidence map must NEVER produce a confident auto-confirm.
 */
@Injectable()
export class ConfidenceCalculator {
  normalize(raw: Record<string, unknown>): Record<string, number> {
    const result: Record<string, number> = {};
    for (const field of REQUIRED_FIELDS) {
      const v = raw[field];
      if (typeof v !== 'number' || Number.isNaN(v)) {
        result[field] = 0;
      } else if (v < 0) {
        result[field] = 0;
      } else if (v > 1) {
        result[field] = 1;
      } else {
        result[field] = v;
      }
    }
    return result;
  }

  /** Aggregate overall confidence = min(per-field). */
  overall(confidence: Record<string, number>): number {
    const vals = Object.values(confidence);
    if (vals.length === 0) return 0;
    return Math.min(...vals);
  }

  /** Returns true iff every required field meets `threshold`. */
  meetsThreshold(confidence: Record<string, number>, threshold: number): boolean {
    return REQUIRED_FIELDS.every((f) => (confidence[f] ?? 0) >= threshold);
  }
}
