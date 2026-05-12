import { EVENT_NAMES } from '@promptlab/events';
import type { LlmProvider } from '@promptlab/types';

/**
 * S10 EXTRACTION-AI — event-name constants + payload types.
 *
 * `run.started` is fired by the worker just before the LLM call.
 * `run.completed` is fired on terminal success/failure with cost + tokens.
 *
 * Downstream of run.completed S10 calls DataPort.writeExtractedRecord which
 * then emits the S11 record.* events. Keep S10 events about the COST/RUN,
 * not about the resulting record.
 */
export const EXTRACTION_EVENTS = {
  RUN_STARTED: EVENT_NAMES.EXTRACTION_RUN_STARTED,
  RUN_COMPLETED: EVENT_NAMES.EXTRACTION_RUN_COMPLETED,
} as const;

export interface RunStartedPayload {
  runId: string;
  workspaceId: string;
  rawEmailId: string;
  provider: LlmProvider;
  modelVersion: string;
  startedAt: string;
}

export interface RunCompletedPayload {
  runId: string;
  workspaceId: string;
  rawEmailId: string;
  provider: LlmProvider;
  status: 'completed' | 'failed' | 'cancelled';
  costCents: number;
  tokensIn: number;
  tokensOut: number;
  latencyMs: number;
  errorText: string | null;
}
