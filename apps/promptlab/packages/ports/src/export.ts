/**
 * ExportPort — S12 EXPORT-SERVICE contract.
 * Consumed by S13 (admin export volume metrics).
 */

import type { ExportFormat } from '@promptlab/types';

export interface ExportSnapshot {
  id: string;
  workspaceId: string;
  format: ExportFormat;
  status: 'queued' | 'running' | 'ready' | 'expired' | 'cancelled' | 'failed';
  recordCount: number | null;
  fileUrl: string | null;
  expiresAt: Date | null;
}

export interface ExportPort {
  create(input: {
    workspaceId: string;
    createdByUserId: string;
    format: ExportFormat;
    filterSnapshot: Record<string, unknown>;
  }): Promise<{ exportId: string }>;
  get(id: string): Promise<ExportSnapshot | null>;
}
