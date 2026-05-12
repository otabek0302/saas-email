"use strict";
/**
 * @promptlab/types — shared enums + DTOs across api + web.
 *
 * Keep this lean. Each enum must match the corresponding Prisma enum
 * in apps/api/prisma/schema.prisma (added by TASK-001).
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.PAYMENT_METHODS = exports.INCOTERMS = exports.EXPORT_FORMATS = exports.LLM_PROVIDERS = exports.RECORD_STATUSES = exports.BACKFILL_WINDOWS = exports.ACCOUNT_STATUSES = exports.CONNECTOR_PROVIDERS = exports.SUBSCRIPTION_STATUSES = exports.BILLING_CYCLES = exports.PLANS = exports.WORKSPACE_ROLES = exports.PLATFORM_ROLES = void 0;
// ─── Roles ────────────────────────────────────────────────────────
exports.PLATFORM_ROLES = ['USER', 'ADMIN', 'SUPER_ADMIN'];
exports.WORKSPACE_ROLES = [
    'workspace_owner',
    'workspace_admin',
    'workspace_reviewer',
    'workspace_member',
];
// ─── Plans ────────────────────────────────────────────────────────
exports.PLANS = ['trial', 'free', 'pro', 'enterprise', 'custom'];
exports.BILLING_CYCLES = ['monthly', 'yearly'];
exports.SUBSCRIPTION_STATUSES = [
    'trialing',
    'active',
    'past_due',
    'canceled',
];
// ─── Mailbox connectors ──────────────────────────────────────────
exports.CONNECTOR_PROVIDERS = ['gmail', 'microsoft365', 'imap'];
exports.ACCOUNT_STATUSES = [
    'connecting',
    'active',
    'paused',
    'error',
    'revoked',
    'deleted',
];
exports.BACKFILL_WINDOWS = [30, 90, 180];
// ─── Extraction ──────────────────────────────────────────────────
exports.RECORD_STATUSES = ['needs-review', 'confirmed', 'rejected'];
exports.LLM_PROVIDERS = ['openai-gpt4o-mini', 'claude-haiku-4-5'];
exports.EXPORT_FORMATS = ['csv', 'xlsx', 'json', 'zip'];
// ─── Procurement schema (worker spec §4) ─────────────────────────
exports.INCOTERMS = ['FOB', 'CIF', 'EXW', 'DDP', 'DAP'];
exports.PAYMENT_METHODS = ['T/T', 'SWIFT', 'LC', 'ACH', 'PayPal', 'other'];
//# sourceMappingURL=index.js.map