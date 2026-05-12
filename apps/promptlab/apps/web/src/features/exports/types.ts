/**
 * Exports feature types (TASK-101).
 */
import type { ExportFormat } from '@promptlab/types';

export type { ExportFormat };

export type ExportStatus =
  | 'queued'
  | 'running'
  | 'ready'
  | 'expired'
  | 'cancelled'
  | 'failed';

export interface ExportRecord {
  id: string;
  workspace_id: string;
  created_by_user_id: string;
  format: ExportFormat;
  status: ExportStatus;
  record_count: number | null;
  file_size_bytes: number | null;
  file_url: string | null;
  filter_snapshot: Record<string, unknown>;
  created_at: string; // ISO
  ready_at: string | null; // ISO
  expires_at: string | null; // ISO
  error_message: string | null;
}

export interface CreateExportInput {
  format: ExportFormat;
  filter_snapshot: Record<string, unknown>;
}
