/**
 * S13 ADMIN-SERVICE — admin-action event names + payload types.
 *
 * Admin writes (user suspend/unsuspend/delete/reset, plan change, refund)
 * are first-class domain events. The S4 audit sink subscribes to these
 * for the append-only audit log.
 *
 * Names follow `<domain>.<noun>.<past-tense-verb>` so they map 1:1 to
 * Kafka topics when this service is later extracted.
 */

export const ADMIN_EVENTS = {
  USER_SUSPENDED: 'admin.user.suspended',
  USER_UNSUSPENDED: 'admin.user.unsuspended',
  USER_PASSWORD_RESET_FORCED: 'admin.user.password_reset_forced',
  USER_DELETED: 'admin.user.deleted',
  WORKSPACE_INSPECTED: 'admin.workspace.inspected',
  CONNECTOR_HEALTH_VIEWED: 'admin.connector.health_viewed',
  BILLING_REFUND_ISSUED: 'admin.billing.refund_issued',
  BILLING_REFUND_REQUESTED: 'admin.billing.refund_requested',
  BILLING_PLAN_FORCED: 'admin.billing.plan_forced',
} as const;

export type AdminEventName = (typeof ADMIN_EVENTS)[keyof typeof ADMIN_EVENTS];

export interface AdminUserSuspendedPayload {
  targetUserId: string;
  actorUserId: string;
  reason: string | null;
  at: string;
}

export interface AdminUserUnsuspendedPayload {
  targetUserId: string;
  actorUserId: string;
  at: string;
}

export interface AdminUserPasswordResetForcedPayload {
  targetUserId: string;
  actorUserId: string;
  at: string;
}

export interface AdminUserDeletedPayload {
  targetUserId: string;
  actorUserId: string;
  at: string;
}

export interface AdminBillingRefundIssuedPayload {
  workspaceId: string;
  actorUserId: string;
  amountCents: number;
  currency: string;
  invoiceId: string | null;
  reason: string;
  requiredSuperAdmin: boolean;
  at: string;
}

export interface AdminBillingRefundRequestedPayload {
  workspaceId: string;
  actorUserId: string;
  amountCents: number;
  currency: string;
  reason: string;
  at: string;
}

export interface AdminBillingPlanForcedPayload {
  workspaceId: string;
  actorUserId: string;
  fromPlan: string;
  toPlan: string;
  at: string;
}

/**
 * Threshold above which refunds require a SUPER_ADMIN co-approval token
 * (2-step). Stored in cents to avoid float math.
 *   500 EUR  ⇢ 50_000 cents.
 */
export const REFUND_SUPER_ADMIN_THRESHOLD_CENTS = 500_00;

/**
 * Compliance feature flag: when set on a workspace, ADMIN may inspect
 * extracted_records.fields raw payload. Default = OFF. Surfaced only as
 * an environment-driven allowlist; see service for read path.
 */
export const COMPLIANCE_INVESTIGATION_FLAG = 'compliance_investigation' as const;
