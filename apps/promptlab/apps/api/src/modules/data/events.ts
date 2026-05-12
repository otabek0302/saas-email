import { EVENT_NAMES } from '@promptlab/events';
import type { RecordStatus, ExtractedFields } from '@promptlab/types';

/**
 * S11 DATA-SERVICE — event-name constants + payload types.
 *
 * - `created` fires once on first persist (auto-confirm or needs-review).
 * - `needs_review` fires whenever overall confidence < workspace threshold
 *    (triggers WS push to reviewers).
 * - `confirmed` / `rejected` fire on manual or auto-state transitions.
 * - `reparsed` fires after extraction.ai produces a new run; status may
 *    flip back to needs-review.
 */
export const DATA_EVENTS = {
  CREATED: EVENT_NAMES.EXTRACTION_RECORD_CREATED,
  NEEDS_REVIEW: EVENT_NAMES.EXTRACTION_RECORD_NEEDS_REVIEW,
  CONFIRMED: EVENT_NAMES.EXTRACTION_RECORD_CONFIRMED,
  REJECTED: EVENT_NAMES.EXTRACTION_RECORD_REJECTED,
  REPARSED: EVENT_NAMES.EXTRACTION_RECORD_REPARSED,
} as const;

export interface RecordCreatedPayload {
  recordId: string;
  workspaceId: string;
  rawEmailId: string;
  extractionRunId: string;
  status: RecordStatus;
  fields: ExtractedFields;
  confidence: Record<string, number>;
  createdAt: string;
}

export interface RecordNeedsReviewPayload {
  recordId: string;
  workspaceId: string;
  overallConfidence: number;
  threshold: number;
}

export interface RecordConfirmedPayload {
  recordId: string;
  workspaceId: string;
  confirmedByUserId: string;
  confirmedAt: string;
}

export interface RecordRejectedPayload {
  recordId: string;
  workspaceId: string;
  rejectedByUserId: string;
  rejectedAt: string;
}

export interface RecordReparsedPayload {
  recordId: string;
  workspaceId: string;
  oldExtractionRunId: string;
  newExtractionRunId: string;
  statusAfter: RecordStatus;
}
