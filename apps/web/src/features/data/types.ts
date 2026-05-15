/**
 * Generic /data feature types.
 *
 * The pivot from procurement-only `extracted_records` to a generic email
 * data store means each row models "one piece of structured data the
 * parser pulled out of an email". Records are typed (contact, invoice,
 * attachment, other) so the UI can fork rendering / facets per type.
 *
 * SCHEMA GAP: The current Prisma schema only stores procurement-shaped
 * rows in `extracted_records.fields` (S11 module). There is no generic
 * `EmailEntity` table for typed contacts/invoices/attachments. Until the
 * API agent adds one, this client is mock-only (sessionStorage-backed
 * empty store).
 */
import type { RecordStatus } from '@promptlab/types';

export type DataRecordType = 'contact' | 'invoice' | 'attachment' | 'other';

export interface DataAttachmentRef {
  filename: string;
  mime: string;
  size: number;
  url: string;
}

/**
 * Generic-shape record. Fields are intentionally minimal — type-specific
 * details live in `fields` (JSON-shaped, varies by type).
 */
export interface DataRecord {
  id: string;
  workspace_id: string;
  source_message_id: string; // raw_emails.provider_message_id
  date_received: string; // ISO
  from_address: string;
  from_name: string | null;
  subject: string;
  body_preview: string;
  type: DataRecordType;
  tags: string[];
  notes: string | null;
  has_attachments: boolean;
  status: RecordStatus;
  /** Type-specific structured fields (amount/currency for invoice, etc.) */
  fields: Record<string, unknown>;
  attachments: DataAttachmentRef[];
  created_at: string;
  updated_at: string;
}

export interface DataFilters {
  q?: string; // full-text on subject + body_preview
  sender?: string;
  type?: DataRecordType[]; // empty/undef = all
  date_from?: string; // ISO
  date_to?: string; // ISO
  amount_min?: number;
  amount_max?: number;
  tags?: string[];
  sort?: 'newest' | 'oldest';
  page?: number;
  limit?: number;
}

export interface DataFacets {
  senders: Array<{ value: string; count: number }>;
  tags: Array<{ value: string; count: number }>;
  types: Array<{ value: DataRecordType; count: number }>;
}

export interface PaginatedData {
  records: DataRecord[];
  facets: DataFacets;
  total: number;
  page: number;
  limit: number;
}

export interface DataPatch {
  tags?: string[];
  notes?: string | null;
  type?: DataRecordType;
  fields?: Record<string, unknown>;
}
