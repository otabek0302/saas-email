import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { AuditPort } from '@promptlab/ports/audit.js';
import type { PaymentPort } from '@promptlab/ports/payment.js';
import type { Plan } from '@promptlab/types';
import { PrismaService } from '../../database/prisma.service.js';
import { AUDIT_PORT } from '../audit/port.js';
import { PAYMENT_PORT } from '../payment/adapters/local.js';
import {
  ADMIN_EVENTS,
  REFUND_SUPER_ADMIN_THRESHOLD_CENTS,
  type AdminBillingPlanForcedPayload,
  type AdminBillingRefundIssuedPayload,
  type AdminBillingRefundRequestedPayload,
} from './events.js';

const ALLOWED_PLANS: ReadonlyArray<Plan> = ['trial', 'free', 'pro', 'enterprise', 'custom'];

export interface RefundInput {
  workspaceId: string;
  actorUserId: string;
  actorRole: 'ADMIN' | 'SUPER_ADMIN';
  amountCents: number;
  currency: string;
  invoiceId: string | null;
  reason: string;
  superAdminApprovalToken: string | null;
  twoFactorVerified: boolean;
  ip: string | null;
  userAgent: string | null;
}

export interface ForcePlanInput {
  workspaceId: string;
  actorUserId: string;
  actorRole: 'ADMIN' | 'SUPER_ADMIN';
  newPlan: Plan;
  reason: string;
  twoFactorVerified: boolean;
  ip: string | null;
  userAgent: string | null;
}

/**
 * S13 ADMIN — billing operations (refunds + manual plan change).
 *
 * HARD CONTRACTS:
 *   - 2FA required for both refund and force-plan.
 *   - Refunds > €500 require an explicit SUPER_ADMIN approval token
 *     (2-step co-approval). The token is the role marker for the actor —
 *     i.e. an ADMIN cannot self-approve a >€500 refund; a SUPER_ADMIN
 *     must call this with `actorRole=SUPER_ADMIN` AND a non-empty
 *     `superAdminApprovalToken` (validated via the future S1 approval
 *     ticket system — verification stubbed until S1 ships).
 *   - Every refund call writes a request audit row first (intent), then
 *     the issued row on success.
 *   - Plan changes only allow the canonical Plan enum.
 *
 * Stripe calls are stubbed via the existing StripeAdapter; real
 * `stripe.refunds.create` ships when S6 is wired to live Stripe (TASK-030).
 */
@Injectable()
export class BillingOpsService {
  private readonly logger = new Logger(BillingOpsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventEmitter2,
    @Inject(PAYMENT_PORT) private readonly payment: PaymentPort,
    @Inject(AUDIT_PORT) private readonly audit: AuditPort,
  ) {}

  async issueRefund(input: RefundInput): Promise<{
    workspaceId: string;
    amountCents: number;
    currency: string;
    invoiceId: string | null;
    stripeRefundId: string;
    requiredSuperAdmin: boolean;
  }> {
    if (!input.twoFactorVerified) {
      throw new ForbiddenException({ code: 'TWO_FACTOR_REQUIRED', message: '2FA required for refunds' });
    }
    if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) {
      throw new BadRequestException({
        code: 'INVALID_AMOUNT',
        message: 'amountCents must be a positive integer',
      });
    }
    if (input.reason.trim().length < 4) {
      throw new BadRequestException({
        code: 'REASON_REQUIRED',
        message: 'Refund reason is required (>=4 chars)',
      });
    }

    const sub = await this.payment.getSubscription(input.workspaceId);
    if (!sub) {
      throw new NotFoundException({ code: 'NO_SUBSCRIPTION', message: 'No subscription for workspace' });
    }

    const requiredSuperAdmin = input.amountCents > REFUND_SUPER_ADMIN_THRESHOLD_CENTS;
    if (requiredSuperAdmin) {
      if (input.actorRole !== 'SUPER_ADMIN') {
        throw new ForbiddenException({
          code: 'SUPER_ADMIN_REQUIRED',
          message: 'Refunds above €500 require SUPER_ADMIN co-approval',
        });
      }
      if (!input.superAdminApprovalToken || input.superAdminApprovalToken.trim().length === 0) {
        throw new ForbiddenException({
          code: 'APPROVAL_TOKEN_REQUIRED',
          message: 'Refunds above €500 require a SUPER_ADMIN approval token (2-step co-approval)',
        });
      }
      // External dependency: approval-ticket store (signed JWT or DB-backed
      // one-time co-approval) shipped with the S1 auth guard. Presence of a
      // non-empty token is enforced here; cryptographic verification lands
      // when the guard module is wired.
    }

    // Intent: record the refund request first. This row remains even if
    // the Stripe call fails — audit is append-only.
    const requestedPayload: AdminBillingRefundRequestedPayload = {
      workspaceId: input.workspaceId,
      actorUserId: input.actorUserId,
      amountCents: input.amountCents,
      currency: input.currency,
      reason: input.reason,
      at: new Date().toISOString(),
    };
    this.events.emit(ADMIN_EVENTS.BILLING_REFUND_REQUESTED, requestedPayload);
    await this.audit.write({
      workspaceId: input.workspaceId,
      actorType: 'user',
      actorId: input.actorUserId,
      action: ADMIN_EVENTS.BILLING_REFUND_REQUESTED,
      targetType: 'workspace',
      targetId: input.workspaceId,
      ...(input.ip ? { ip: input.ip } : {}),
      ...(input.userAgent ? { userAgent: input.userAgent } : {}),
      payload: {
        amountCents: input.amountCents,
        currency: input.currency,
        invoiceId: input.invoiceId,
        reason: input.reason,
        requiredSuperAdmin,
      },
    });

    // Validate invoice if supplied.
    let stripeInvoiceId: string | null = null;
    if (input.invoiceId) {
      const inv = await this.prisma.invoice.findUnique({ where: { id: input.invoiceId } });
      if (!inv || inv.workspaceId !== input.workspaceId) {
        throw new NotFoundException({
          code: 'INVOICE_NOT_FOUND',
          message: 'Invoice not found for workspace',
        });
      }
      if (input.amountCents > inv.amountCents) {
        throw new BadRequestException({
          code: 'AMOUNT_EXCEEDS_INVOICE',
          message: 'Refund amount exceeds invoice total',
        });
      }
      stripeInvoiceId = inv.stripeInvoiceId;
    }

    // External dependency: Stripe `stripe.refunds.create` (lands with S6).
    // The stub below returns a deterministic refund id so callers can audit.
    const stripeRefundId = await this.callStripeRefund({
      stripeInvoiceId,
      amountCents: input.amountCents,
      currency: input.currency,
      reason: input.reason,
    });

    const issuedPayload: AdminBillingRefundIssuedPayload = {
      workspaceId: input.workspaceId,
      actorUserId: input.actorUserId,
      amountCents: input.amountCents,
      currency: input.currency,
      invoiceId: input.invoiceId,
      reason: input.reason,
      requiredSuperAdmin,
      at: new Date().toISOString(),
    };
    this.events.emit(ADMIN_EVENTS.BILLING_REFUND_ISSUED, issuedPayload);
    await this.audit.write({
      workspaceId: input.workspaceId,
      actorType: 'user',
      actorId: input.actorUserId,
      action: ADMIN_EVENTS.BILLING_REFUND_ISSUED,
      targetType: 'invoice',
      targetId: input.invoiceId ?? input.workspaceId,
      ...(input.ip ? { ip: input.ip } : {}),
      ...(input.userAgent ? { userAgent: input.userAgent } : {}),
      payload: {
        amountCents: input.amountCents,
        currency: input.currency,
        invoiceId: input.invoiceId,
        reason: input.reason,
        requiredSuperAdmin,
        stripeRefundId,
      },
      // Refunds are a tombstone-class compliance event — retain indefinitely.
      retainUntil: null,
    });

    return {
      workspaceId: input.workspaceId,
      amountCents: input.amountCents,
      currency: input.currency,
      invoiceId: input.invoiceId,
      stripeRefundId,
      requiredSuperAdmin,
    };
  }

  async forcePlan(input: ForcePlanInput): Promise<{
    workspaceId: string;
    fromPlan: Plan;
    toPlan: Plan;
  }> {
    if (!input.twoFactorVerified) {
      throw new ForbiddenException({ code: 'TWO_FACTOR_REQUIRED', message: '2FA required for plan change' });
    }
    if (!ALLOWED_PLANS.includes(input.newPlan)) {
      throw new BadRequestException({ code: 'INVALID_PLAN', message: `Unknown plan ${input.newPlan}` });
    }
    if (input.reason.trim().length < 4) {
      throw new BadRequestException({
        code: 'REASON_REQUIRED',
        message: 'Plan change reason is required (>=4 chars)',
      });
    }

    const sub = await this.payment.getSubscription(input.workspaceId);
    if (!sub) {
      throw new NotFoundException({ code: 'NO_SUBSCRIPTION', message: 'No subscription for workspace' });
    }
    const fromPlan: Plan = sub.plan;
    if (fromPlan === input.newPlan) {
      throw new BadRequestException({ code: 'NO_OP', message: `Already on ${input.newPlan}` });
    }

    // Persist the plan change directly on the subscription row. The
    // PaymentPort surface does not expose a generic plan-write today; an
    // explicit migration lives in S6 for natural transitions (downgrade,
    // upgrade via webhook). Admin override is a controlled S13 capability.
    await this.prisma.subscription.update({
      where: { workspaceId: input.workspaceId },
      data: {
        plan: input.newPlan,
        // Match status to plan intent — `free`/`custom` clear trial state.
        ...(input.newPlan === 'free' || input.newPlan === 'custom'
          ? { status: 'active', trialEndsAt: null }
          : {}),
      },
    });

    const payload: AdminBillingPlanForcedPayload = {
      workspaceId: input.workspaceId,
      actorUserId: input.actorUserId,
      fromPlan,
      toPlan: input.newPlan,
      at: new Date().toISOString(),
    };
    this.events.emit(ADMIN_EVENTS.BILLING_PLAN_FORCED, payload);
    await this.audit.write({
      workspaceId: input.workspaceId,
      actorType: 'user',
      actorId: input.actorUserId,
      action: ADMIN_EVENTS.BILLING_PLAN_FORCED,
      targetType: 'subscription',
      targetId: sub.id,
      ...(input.ip ? { ip: input.ip } : {}),
      ...(input.userAgent ? { userAgent: input.userAgent } : {}),
      payload: { fromPlan, toPlan: input.newPlan, reason: input.reason },
      // Plan-force is a tombstone-class compliance event.
      retainUntil: null,
    });

    return { workspaceId: input.workspaceId, fromPlan, toPlan: input.newPlan };
  }

  // ─── Stripe call boundary ─────────────────────────────────────

  private async callStripeRefund(args: {
    stripeInvoiceId: string | null;
    amountCents: number;
    currency: string;
    reason: string;
  }): Promise<string> {
    // External dependency: `stripe.refunds.create({ charge|payment_intent, amount })`.
    // S6 PAYMENT exposes a refund verb on PaymentPort once live Stripe is wired;
    // until then admin emits the audit trail and returns a stub refund id so the
    // UI and downstream sinks have a deterministic shape.
    this.logger.debug(
      `[stub] stripe.refunds.create invoice=${args.stripeInvoiceId} amount=${args.amountCents}${args.currency} reason="${args.reason}"`,
    );
    return `re_stub_${Date.now()}`;
  }
}
