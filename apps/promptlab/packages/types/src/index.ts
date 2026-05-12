/**
 * @promptlab/types — shared enums + DTOs across api + web.
 *
 * Keep this lean. Each enum must match the corresponding Prisma enum
 * in apps/api/prisma/schema.prisma (added by TASK-001).
 */

// ─── Roles ────────────────────────────────────────────────────────
export const PLATFORM_ROLES = ['USER', 'ADMIN', 'SUPER_ADMIN'] as const;
export type PlatformRole = (typeof PLATFORM_ROLES)[number];

export const WORKSPACE_ROLES = [
  'workspace_owner',
  'workspace_admin',
  'workspace_reviewer',
  'workspace_member',
] as const;
export type WorkspaceRole = (typeof WORKSPACE_ROLES)[number];

// ─── Plans ────────────────────────────────────────────────────────
export const PLANS = ['trial', 'free', 'pro', 'enterprise', 'custom'] as const;
export type Plan = (typeof PLANS)[number];

export const BILLING_CYCLES = ['monthly', 'yearly'] as const;
export type BillingCycle = (typeof BILLING_CYCLES)[number];

export const SUBSCRIPTION_STATUSES = [
  'trialing',
  'active',
  'past_due',
  'canceled',
] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

// ─── Mailbox connectors ──────────────────────────────────────────
export const CONNECTOR_PROVIDERS = ['gmail', 'microsoft365', 'imap'] as const;
export type ConnectorProvider = (typeof CONNECTOR_PROVIDERS)[number];

export const ACCOUNT_STATUSES = [
  'connecting',
  'active',
  'paused',
  'error',
  'revoked',
  'deleted',
] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

export const BACKFILL_WINDOWS = [30, 90, 180] as const;
export type BackfillWindow = (typeof BACKFILL_WINDOWS)[number];

// ─── Extraction ──────────────────────────────────────────────────
export const RECORD_STATUSES = ['needs-review', 'confirmed', 'rejected'] as const;
export type RecordStatus = (typeof RECORD_STATUSES)[number];

export const LLM_PROVIDERS = ['openai-gpt4o-mini', 'claude-haiku-4-5'] as const;
export type LlmProvider = (typeof LLM_PROVIDERS)[number];

export const EXPORT_FORMATS = ['csv', 'xlsx', 'json', 'zip'] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

// ─── Procurement schema (worker spec §4) ─────────────────────────
export const INCOTERMS = ['FOB', 'CIF', 'EXW', 'DDP', 'DAP'] as const;
export type Incoterm = (typeof INCOTERMS)[number];

export const PAYMENT_METHODS = ['T/T', 'SWIFT', 'LC', 'ACH', 'PayPal', 'other'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/**
 * Canonical extracted-record fields. Matches worker spec §4 column list
 * verbatim (UI labels live in apps/web; types are stack-shared).
 */
export interface ExtractedFields {
  status: RecordStatus;
  date_received: string;             // ISO
  supplier: string;
  product_or_sku: string;
  quantity: number | null;
  unit_price: number | null;
  total: number | null;
  currency: string | null;           // ISO 4217
  delivery_type: Incoterm | null;
  lead_time: string | null;
  payment_terms: string | null;       // free text e.g. "30% advance, 70% on BL"
  payment_method: PaymentMethod | null;
  attachments: Array<{ filename: string; mime: string; size: number; url: string }>;
  confidence: Record<string, number>;  // per-field 0.0..1.0
}

// ─── API envelope ────────────────────────────────────────────────
export interface ApiSuccess<T> {
  success: true;
  data: T;
  meta?: { total: number; page: number; limit: number };
}

export interface ApiError {
  success: false;
  data: null;
  error: {
    code: string;
    message: string;
    details?: Array<{ field: string; issue: string }>;
  };
}

export type ApiResponse<T> = ApiSuccess<T> | ApiError;
