import { BadRequestException, Injectable } from '@nestjs/common';
import type { RecordStatus } from '@promptlab/types';
import type { RecordStatus as PrismaRecordStatus } from '@prisma/client';

/**
 * S11 DATA-SERVICE — pure status workflow rules.
 *
 * Worker spec §4 transitions:
 *   needs-review → confirmed | rejected
 *   confirmed    ↔ rejected   (allowed, with audit per flip)
 *   rejected     ↔ confirmed
 *
 * Each transition writes a per-row audit event (NOT batched) per worker
 * spec §4 hard contract on bulk actions.
 */
@Injectable()
export class StatusService {
  /**
   * Validates that `from → to` is a legal transition. Throws if not.
   */
  assertTransitionAllowed(from: RecordStatus, to: RecordStatus): void {
    if (from === to) {
      throw new BadRequestException({
        code: 'STATUS_NOOP',
        message: `Record already in status '${to}'`,
      });
    }
    const allowed = STATUS_GRAPH[from];
    if (!allowed.includes(to)) {
      throw new BadRequestException({
        code: 'STATUS_TRANSITION_FORBIDDEN',
        message: `Transition '${from}' → '${to}' is not allowed`,
      });
    }
  }

  /**
   * Worker-spec auto-confirm logic.
   *
   * Returns 'confirmed' iff EVERY field confidence ≥ threshold. The overall
   * confidence is a secondary safety check.
   */
  computeInitialStatus(input: {
    confidence: Record<string, number>;
    threshold: number;
  }): RecordStatus {
    const values = Object.values(input.confidence);
    if (values.length === 0) return 'needs-review';
    const allPass = values.every((v) => v >= input.threshold);
    return allPass ? 'confirmed' : 'needs-review';
  }

  /** Compute lowest per-field confidence for needs-review payload. */
  overallConfidence(confidence: Record<string, number>): number {
    const values = Object.values(confidence);
    if (values.length === 0) return 0;
    return Math.min(...values);
  }

  /** Map domain enum (kebab-case) ↔ Prisma enum (snake_case). */
  toPrisma(status: RecordStatus): PrismaRecordStatus {
    return status === 'needs-review' ? 'needs_review' : (status as PrismaRecordStatus);
  }

  fromPrisma(status: PrismaRecordStatus): RecordStatus {
    return status === 'needs_review' ? 'needs-review' : (status as RecordStatus);
  }
}

const STATUS_GRAPH: Record<RecordStatus, RecordStatus[]> = {
  'needs-review': ['confirmed', 'rejected'],
  confirmed: ['rejected'],
  rejected: ['confirmed'],
};
