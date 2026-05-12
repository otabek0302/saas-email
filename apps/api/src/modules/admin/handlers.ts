import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Headers,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { z } from 'zod';
import { PLANS, type Plan } from '@promptlab/types';
import { AdminService } from './service.js';
import { BillingOpsService } from './billing-ops.service.js';
import { ConnectorHealthService } from './connector-health.service.js';

/**
 * S13 ADMIN-SERVICE — HTTP surface.
 *
 * Auth headers (stand-ins for the upstream auth guard, matching other
 * modules' conventions):
 *   x-user-id          — caller user id
 *   x-user-role        — caller role: USER | ADMIN | SUPER_ADMIN
 *   x-2fa-verified     — "true" when 2FA was satisfied within current session
 *   x-super-admin-token — co-approval ticket for high-value refunds
 *
 * Routes:
 *   GET    /api/admin/users
 *   GET    /api/admin/users/:id
 *   POST   /api/admin/users/:id/suspend
 *   POST   /api/admin/users/:id/unsuspend
 *   POST   /api/admin/users/:id/reset-password
 *   DELETE /api/admin/users/:id
 *   GET    /api/admin/workspaces
 *   GET    /api/admin/workspaces/:id
 *   GET    /api/admin/connectors/health
 *   POST   /api/admin/billing/:workspaceId/refund
 *   POST   /api/admin/billing/:workspaceId/plan
 */

const userSearchSchema = z.object({
  q: z.string().trim().min(1).max(120).optional(),
  role: z.enum(['USER', 'ADMIN', 'SUPER_ADMIN']).optional(),
  status: z.enum(['active', 'suspended', 'deleted']).optional(),
  cursor: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

const workspaceSearchSchema = z.object({
  q: z.string().trim().min(1).max(120).optional(),
  cursor: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

const suspendSchema = z.object({ reason: z.string().trim().min(1).max(500).optional() });

const refundSchema = z.object({
  amountCents: z.number().int().positive().max(1_000_000_00),
  currency: z.string().trim().min(3).max(3).default('eur'),
  invoiceId: z.string().uuid().nullable().optional(),
  reason: z.string().trim().min(4).max(500),
});

const planSchema = z.object({
  plan: z.enum(PLANS),
  reason: z.string().trim().min(4).max(500),
});

const healthQuerySchema = z.object({
  windowHours: z.coerce.number().int().min(1).max(168).optional(),
});

type AdminRole = 'ADMIN' | 'SUPER_ADMIN';

interface AdminContext {
  userId: string;
  role: AdminRole;
  twoFactorVerified: boolean;
  superAdminApprovalToken: string | null;
  ip: string | null;
  userAgent: string | null;
}

@Controller('admin')
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly billingOps: BillingOpsService,
    private readonly health: ConnectorHealthService,
  ) {}

  // ─── Users ────────────────────────────────────────────────────

  @Get('users')
  async listUsers(@Req() req: FastifyRequest, @Query() rawQuery: unknown) {
    this.requireAdmin(req);
    const q = userSearchSchema.parse(rawQuery ?? {});
    const data = await this.admin.searchUsers({
      ...(q.q ? { query: q.q } : {}),
      ...(q.role ? { role: q.role } : {}),
      ...(q.status ? { status: q.status } : {}),
      ...(q.cursor ? { cursor: q.cursor } : {}),
      limit: q.limit,
    });
    return { success: true, data };
  }

  @Get('users/:id')
  async getUser(@Req() req: FastifyRequest, @Param('id') id: string) {
    this.requireAdmin(req);
    const data = await this.admin.getUser(id);
    return { success: true, data };
  }

  @Post('users/:id/suspend')
  async suspendUser(
    @Req() req: FastifyRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const ctx = this.requireAdmin(req);
    const parsed = suspendSchema.parse(body ?? {});
    const data = await this.admin.suspendUser({
      targetUserId: id,
      actorUserId: ctx.userId,
      reason: parsed.reason ?? null,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
    });
    return { success: true, data };
  }

  @Post('users/:id/unsuspend')
  async unsuspendUser(@Req() req: FastifyRequest, @Param('id') id: string) {
    const ctx = this.requireAdmin(req);
    const data = await this.admin.unsuspendUser({
      targetUserId: id,
      actorUserId: ctx.userId,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
    });
    return { success: true, data };
  }

  @Post('users/:id/reset-password')
  async resetPassword(@Req() req: FastifyRequest, @Param('id') id: string) {
    const ctx = this.requireAdmin(req);
    const data = await this.admin.forcePasswordReset({
      targetUserId: id,
      actorUserId: ctx.userId,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
    });
    return { success: true, data };
  }

  @Delete('users/:id')
  async deleteUser(@Req() req: FastifyRequest, @Param('id') id: string) {
    const ctx = this.requireAdmin(req);
    const data = await this.admin.deleteUser({
      targetUserId: id,
      actorUserId: ctx.userId,
      actorRole: ctx.role,
      twoFactorVerified: ctx.twoFactorVerified,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
    });
    return { success: true, data };
  }

  // ─── Workspaces ───────────────────────────────────────────────

  @Get('workspaces')
  async listWorkspaces(@Req() req: FastifyRequest, @Query() rawQuery: unknown) {
    this.requireAdmin(req);
    const q = workspaceSearchSchema.parse(rawQuery ?? {});
    const data = await this.admin.searchWorkspaces({
      ...(q.q ? { query: q.q } : {}),
      ...(q.cursor ? { cursor: q.cursor } : {}),
      limit: q.limit,
    });
    return { success: true, data };
  }

  @Get('workspaces/:id')
  async getWorkspace(@Req() req: FastifyRequest, @Param('id') id: string) {
    const ctx = this.requireAdmin(req);
    const data = await this.admin.getWorkspaceSummary({
      workspaceId: id,
      actorUserId: ctx.userId,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
    });
    return { success: true, data };
  }

  // ─── Connector health ─────────────────────────────────────────

  @Get('connectors/health')
  async connectorHealth(@Req() req: FastifyRequest, @Query() rawQuery: unknown) {
    this.requireAdmin(req);
    const q = healthQuerySchema.parse(rawQuery ?? {});
    const data = await this.health.getHealth({
      ...(q.windowHours !== undefined ? { windowHours: q.windowHours } : {}),
    });
    return { success: true, data };
  }

  // ─── Billing ops ──────────────────────────────────────────────

  @Post('billing/:workspaceId/refund')
  async refund(
    @Req() req: FastifyRequest,
    @Param('workspaceId') workspaceId: string,
    @Body() body: unknown,
  ) {
    const ctx = this.requireAdmin(req);
    const parsed = refundSchema.parse(body);
    const data = await this.billingOps.issueRefund({
      workspaceId,
      actorUserId: ctx.userId,
      actorRole: ctx.role,
      amountCents: parsed.amountCents,
      currency: parsed.currency.toLowerCase(),
      invoiceId: parsed.invoiceId ?? null,
      reason: parsed.reason,
      superAdminApprovalToken: ctx.superAdminApprovalToken,
      twoFactorVerified: ctx.twoFactorVerified,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
    });
    return { success: true, data };
  }

  @Post('billing/:workspaceId/plan')
  async forcePlan(
    @Req() req: FastifyRequest,
    @Param('workspaceId') workspaceId: string,
    @Body() body: unknown,
  ) {
    const ctx = this.requireAdmin(req);
    const parsed = planSchema.parse(body);
    const data = await this.billingOps.forcePlan({
      workspaceId,
      actorUserId: ctx.userId,
      actorRole: ctx.role,
      newPlan: parsed.plan as Plan,
      reason: parsed.reason,
      twoFactorVerified: ctx.twoFactorVerified,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
    });
    return { success: true, data };
  }

  // ─── auth helper (stub) ───────────────────────────────────────

  /**
   * Resolve admin context from headers.
   *
   * External dependency: IdentityGuard (S1) and req.user injection. Until that
   * lands, this module follows the repo-wide x-user-* header convention. The
   * service-layer typed-confirm + 2FA contract is unaffected by this stub.
   */
  private requireAdmin(req: FastifyRequest): AdminContext {
    const userId = readHeader(req, 'x-user-id');
    const role = readHeader(req, 'x-user-role');
    if (!userId) {
      throw new ForbiddenException({ code: 'UNAUTHENTICATED', message: 'Missing x-user-id' });
    }
    if (role !== 'ADMIN' && role !== 'SUPER_ADMIN') {
      throw new ForbiddenException({
        code: 'ADMIN_REQUIRED',
        message: 'ADMIN or SUPER_ADMIN role required',
      });
    }
    const twoFa = readHeader(req, 'x-2fa-verified');
    const approval = readHeader(req, 'x-super-admin-token');
    const ip = (req.ip as string | undefined) ?? null;
    const ua = (req.headers['user-agent'] as string | undefined) ?? null;
    return {
      userId,
      role,
      twoFactorVerified: twoFa === 'true',
      superAdminApprovalToken: approval ?? null,
      ip,
      userAgent: ua,
    };
  }
}

function readHeader(req: FastifyRequest, name: string): string | null {
  const value = req.headers[name];
  if (typeof value === 'string') return value;
  if (Array.isArray(value) && value.length > 0) return value[0] ?? null;
  return null;
}
