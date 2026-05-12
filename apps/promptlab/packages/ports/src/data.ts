/**
 * DataPort — S11 DATA-SERVICE contract.
 * Consumed by S10 (writes records), S12 (streams records for export),
 * S13 (admin counts).
 */

import type { ExtractedFields, RecordStatus } from '@promptlab/types';

export interface ExtractedRecordRef {
  id: string;
  workspaceId: string;
  rawEmailId: string;
  extractionRunId: string;
  status: RecordStatus;
  fields: ExtractedFields;
  confidence: Record<string, number>;
  createdAt: Date;
}

export interface DataPortFilter {
  workspaceId: string;
  status?: RecordStatus;
  supplier?: string;
  dateFrom?: Date;
  dateTo?: Date;
  fullText?: string;
}

export interface DataPort {
  writeExtractedRecord(input: {
    workspaceId: string;
    rawEmailId: string;
    extractionRunId: string;
    fields: ExtractedFields;
    confidence: Record<string, number>;
    autoConfirmThreshold: number;
  }): Promise<{ id: string; status: RecordStatus }>;
  getRecord(id: string): Promise<ExtractedRecordRef | null>;
  streamForExport(filter: DataPortFilter): AsyncIterable<ExtractedRecordRef>;
  countByStatus(workspaceId: string): Promise<Record<RecordStatus, number>>;
}
