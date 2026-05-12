import { EVENT_NAMES } from '@promptlab/events';
import type { ExportFormat } from '@promptlab/types';

/**
 * S12 EXPORT-SERVICE — event-name constants + payload types.
 *
 * Lifecycle:
 *   created    → user requested an export (queued)
 *   ready      → worker uploaded the file; signed URL active for 24h
 *   downloaded → user fetched the signed URL (per-download audit)
 *   expired    → cron swept past 24h; fileUrl nullified
 */
export const EXPORT_EVENTS = {
  CREATED: EVENT_NAMES.EXPORT_CREATED,
  READY: EVENT_NAMES.EXPORT_READY,
  DOWNLOADED: EVENT_NAMES.EXPORT_DOWNLOADED,
  EXPIRED: EVENT_NAMES.EXPORT_EXPIRED,
} as const;

export interface ExportCreatedPayload {
  exportId: string;
  workspaceId: string;
  createdByUserId: string;
  format: ExportFormat;
  filterSnapshot: Record<string, unknown>;
}

export interface ExportReadyPayload {
  exportId: string;
  workspaceId: string;
  format: ExportFormat;
  recordCount: number;
  fileUrl: string;
  fileSizeBytes: number;
  expiresAt: string;
}

export interface ExportDownloadedPayload {
  exportId: string;
  workspaceId: string;
  downloadedByUserId: string;
  downloadedAt: string;
}

export interface ExportExpiredPayload {
  exportId: string;
  workspaceId: string;
  expiredAt: string;
}
