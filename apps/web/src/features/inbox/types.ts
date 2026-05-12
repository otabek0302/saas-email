/**
 * Inbox feature types (TASK-093 / TASK-094).
 *
 * Mirrors `@promptlab/types`' ExtractedFields with the additional
 * UI envelope (id, account, source_email, raw_data) the side-panel
 * and table need but the API contract keeps internal.
 */
import type {
  ExtractedFields,
  Incoterm,
  PaymentMethod,
  RecordStatus,
} from '@promptlab/types';

export type { ExtractedFields, Incoterm, PaymentMethod, RecordStatus };

export interface ExtractedRecord extends ExtractedFields {
  id: string;
  account_id: string;
  account_label: string; // e.g. "ops@acme.com (Gmail)"
  source_email: SourceEmail;
  created_at: string; // ISO
  updated_at: string; // ISO
  llm_provider: string;
}

export interface SourceEmail {
  message_id: string;
  subject: string;
  from: string;
  to: string[];
  received_at: string; // ISO
  body_html: string | null; // sanitized via DOMPurify before render
  body_text: string | null;
}

export interface ExtractedFilters {
  supplier?: string;
  status?: RecordStatus[];
  date_from?: string; // ISO
  date_to?: string; // ISO
  confidence_min?: number; // 0..1
  confidence_max?: number; // 0..1
  sort?: 'newest' | 'oldest' | 'confidence-asc' | 'confidence-desc';
  page?: number;
  limit?: number;
}

export interface PaginatedExtracted {
  records: ExtractedRecord[];
  total: number;
  page: number;
  limit: number;
}

export type BulkAction = 'confirm' | 'reject' | 'reparse';
