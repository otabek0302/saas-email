/**
 * Extraction-rule feature types (TASK: /rules UI).
 *
 * Mirrors the Prisma `ExtractionRule` model + the API's CreateRuleBody DTO
 * (apps/api/src/modules/extraction-ai/handlers.ts). Filters are validated
 * client-side with Zod so the RuleBuilder form can fail-fast before POST.
 */
import { z } from 'zod';

// ─── DataTypes ───────────────────────────────────────────────────────

/**
 * Per spec — four user-visible data types. "body" requires explicit GDPR
 * consent click before it can be added to a rule's selection.
 */
export const dataTypeEnum = z.enum([
  'contacts',
  'invoices',
  'attachments',
  'body',
]);
export type DataType = z.infer<typeof dataTypeEnum>;

export const DATA_TYPE_LABELS: Record<DataType, string> = {
  contacts: 'Contacts',
  invoices: 'Invoices',
  attachments: 'Attachments',
  body: 'Body (text)',
};

export const DATA_TYPE_DESCRIPTIONS: Record<DataType, string> = {
  contacts: 'Names, email addresses, phone numbers, signatures.',
  invoices: 'Supplier, totals, line items, taxes, due dates.',
  attachments: 'File metadata and parsed attachment content.',
  body: 'Full email body text — requires explicit consent.',
};

// ─── Filters ─────────────────────────────────────────────────────────

export const ruleFiltersSchema = z.object({
  dateRange: z
    .object({
      from: z.string().nullable(),
      to: z.string().nullable(),
    })
    .optional(),
  senderDomains: z.array(z.string().min(1)).default([]),
  subjectKeywords: z.array(z.string().min(1)).default([]),
  hasAttachment: z.boolean().nullable().default(null),
});
export type RuleFilters = z.infer<typeof ruleFiltersSchema>;

export const EMPTY_FILTERS: RuleFilters = {
  dateRange: { from: null, to: null },
  senderDomains: [],
  subjectKeywords: [],
  hasAttachment: null,
};

// ─── Rule (server shape) ─────────────────────────────────────────────

export type ExtractionRuleStatus = 'active' | 'archived';

export interface ExtractionRule {
  id: string;
  workspaceId: string;
  userId: string;
  name: string;
  version: number;
  dataTypes: string[]; // server stores as String[] (free-form by schema)
  filters: RuleFilters | Record<string, unknown>;
  bodyConsentAt: string | null; // ISO
  status: ExtractionRuleStatus;
  createdAt: string; // ISO
}

// ─── Create / Update DTOs ────────────────────────────────────────────

export const createRuleSchema = z.object({
  name: z.string().min(1, 'Name is required').max(120, 'Max 120 characters'),
  dataTypes: z.array(dataTypeEnum).min(1, 'Pick at least one data type'),
  filters: ruleFiltersSchema,
  bodyConsent: z.boolean().default(false),
});
export type CreateRuleInput = z.infer<typeof createRuleSchema>;

export interface UpdateRuleInput {
  name?: string;
  filters?: RuleFilters;
}

// ─── Preview / Run responses ─────────────────────────────────────────

export interface RulePreviewSampleRow {
  rawEmailId: string;
  /** Optional preview enrichment when the backend wires this up. */
  subject?: string;
  from?: string;
  receivedAt?: string;
}

export interface RulePreviewResult {
  ruleId: string;
  matched: number;
  sample: RulePreviewSampleRow[];
}

export interface RuleRunResult {
  enqueued: number;
}

export interface RuleRunSnapshot {
  id: string;
  ruleId: string | null;
  status: 'queued' | 'running' | 'success' | 'failed' | 'cancelled';
  createdAt: string;
  finishedAt: string | null;
}
