/**
 * @promptlab/types — shared enums + DTOs across api + web.
 *
 * Keep this lean. Each enum must match the corresponding Prisma enum
 * in apps/api/prisma/schema.prisma (added by TASK-001).
 */
export declare const PLATFORM_ROLES: readonly ["USER", "ADMIN", "SUPER_ADMIN"];
export type PlatformRole = (typeof PLATFORM_ROLES)[number];
export declare const WORKSPACE_ROLES: readonly ["workspace_owner", "workspace_admin", "workspace_reviewer", "workspace_member"];
export type WorkspaceRole = (typeof WORKSPACE_ROLES)[number];
export declare const PLANS: readonly ["trial", "free", "pro", "enterprise", "custom"];
export type Plan = (typeof PLANS)[number];
export declare const BILLING_CYCLES: readonly ["monthly", "yearly"];
export type BillingCycle = (typeof BILLING_CYCLES)[number];
export declare const SUBSCRIPTION_STATUSES: readonly ["trialing", "active", "past_due", "canceled"];
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];
export declare const CONNECTOR_PROVIDERS: readonly ["gmail", "microsoft365", "imap"];
export type ConnectorProvider = (typeof CONNECTOR_PROVIDERS)[number];
export declare const ACCOUNT_STATUSES: readonly ["connecting", "active", "paused", "error", "revoked", "deleted"];
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];
export declare const BACKFILL_WINDOWS: readonly [30, 90, 180];
export type BackfillWindow = (typeof BACKFILL_WINDOWS)[number];
export declare const RECORD_STATUSES: readonly ["needs-review", "confirmed", "rejected"];
export type RecordStatus = (typeof RECORD_STATUSES)[number];
export declare const LLM_PROVIDERS: readonly ["openai-gpt4o-mini", "claude-haiku-4-5"];
export type LlmProvider = (typeof LLM_PROVIDERS)[number];
export declare const EXPORT_FORMATS: readonly ["csv", "xlsx", "json", "zip"];
export type ExportFormat = (typeof EXPORT_FORMATS)[number];
export declare const INCOTERMS: readonly ["FOB", "CIF", "EXW", "DDP", "DAP"];
export type Incoterm = (typeof INCOTERMS)[number];
export declare const PAYMENT_METHODS: readonly ["T/T", "SWIFT", "LC", "ACH", "PayPal", "other"];
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
/**
 * Canonical extracted-record fields. Matches worker spec §4 column list
 * verbatim (UI labels live in apps/web; types are stack-shared).
 */
export interface ExtractedFields {
    status: RecordStatus;
    date_received: string;
    supplier: string;
    product_or_sku: string;
    quantity: number | null;
    unit_price: number | null;
    total: number | null;
    currency: string | null;
    delivery_type: Incoterm | null;
    lead_time: string | null;
    payment_terms: string | null;
    payment_method: PaymentMethod | null;
    attachments: Array<{
        filename: string;
        mime: string;
        size: number;
        url: string;
    }>;
    confidence: Record<string, number>;
}
export interface ApiSuccess<T> {
    success: true;
    data: T;
    meta?: {
        total: number;
        page: number;
        limit: number;
    };
}
export interface ApiError {
    success: false;
    data: null;
    error: {
        code: string;
        message: string;
        details?: Array<{
            field: string;
            issue: string;
        }>;
    };
}
export type ApiResponse<T> = ApiSuccess<T> | ApiError;
//# sourceMappingURL=index.d.ts.map