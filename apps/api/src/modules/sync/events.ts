import { EVENT_NAMES } from '@promptlab/events';

/**
 * S9 SYNC-SERVICE — event-name constants + payload types.
 *
 * Subscribers:
 *   - S10 EXTRACTION-AI — listens on RAW_EMAIL_RECEIVED to queue parse runs
 *   - S13 ADMIN         — listens on all sync events for health dashboards
 *   - S4 AUDIT          — listens on lifecycle events
 *   - Frontend          — polls ACCOUNT_SYNC_PROGRESS via REST (SyncGateway was removed)
 */
export const SYNC_EVENTS = {
  SYNC_STARTED: EVENT_NAMES.ACCOUNT_SYNC_STARTED,
  SYNC_PROGRESS: EVENT_NAMES.ACCOUNT_SYNC_PROGRESS,
  SYNC_COMPLETED: EVENT_NAMES.ACCOUNT_SYNC_COMPLETED,
  SYNC_FAILED: EVENT_NAMES.ACCOUNT_SYNC_FAILED,
  RAW_EMAIL_RECEIVED: EVENT_NAMES.RAW_EMAIL_RECEIVED,
} as const;

// ─── Payload types ────────────────────────────────────────────────

export interface AccountSyncStartedPayload {
  jobId: string;
  accountId: string;
  workspaceId: string;
  type: 'backfill' | 'incremental';
  startedAt: string;
}

export interface AccountSyncProgressPayload {
  jobId: string;
  accountId: string;
  processed: number;
  total: number | null;
  percent: number | null;
  errorCount: number;
  /// Per-batch event — emitted every N messages or every M seconds.
  emittedAt: string;
}

export interface AccountSyncCompletedPayload {
  jobId: string;
  accountId: string;
  workspaceId: string;
  type: 'backfill' | 'incremental';
  processed: number;
  errorCount: number;
  finalCursor: string;
  durationMs: number;
}

export interface AccountSyncFailedPayload {
  jobId: string;
  accountId: string;
  workspaceId: string;
  errorCode: string;
  errorMessage: string;
  isRetryable: boolean;
  retryCount: number;
}

export interface RawEmailReceivedPayload {
  rawEmailId: string;
  workspaceId: string;
  accountId: string;
  providerMessageId: string;
  fromEmail: string;
  receivedAt: string;
  hasAttachments: boolean;
}
