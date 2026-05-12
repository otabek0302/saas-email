import {
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { AuditPort } from '@promptlab/ports/audit.js';
import type { IdentityPort, IdentityUser } from '@promptlab/ports/identity.js';
import type {
  WorkspacePort,
  WorkspaceSummary,
} from '@promptlab/ports/workspace.js';
import { PrismaService } from '../../database/prisma.service.js';
import { AUDIT_PORT } from '../audit/port.js';
import { IDENTITY_PORT } from '../identity/adapters/local.js';
import { WORKSPACE_PORT } from '../workspace/adapters/local.js';
import {
  ADMIN_EVENTS,
  type AdminUserDeletedPayload,
  type AdminUserPasswordResetForcedPayload,
  type AdminUserSuspendedPayload,
  type AdminUserUnsuspendedPayload,
} from './events.js';

/**
 * S13 ADMIN-SERVICE — orchestrator.
 *
 * Consumes ports (IdentityPort, WorkspacePort, AuditPort) so this module
 * never reaches into S1/S7's internals. Direct Prisma access is limited
 * to admin-owned read paths (search/listing) where no port surface exists.
 *
 * HARD CONTRACTS:
 *   - Every write action emits a domain event AND writes an audit row.
 *   - ADMIN reads of user/workspace data NEVER expose raw extracted_records.fields
 *     unless the workspace has `compliance_investigation` flag set.
 *   - Refunds > €500 require SUPER_ADMIN approval token (enforced in
 *     billing-ops.service.ts; this orchestrator only validates RBAC).
 */
@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventEmitter2,
    @Inject(IDENTITY_PORT) private readonly identity: IdentityPort,
    @Inject(WORKSPACE_PORT) private readonly workspace: WorkspacePort,
    @Inject(AUDIT_PORT) private readonly audit: AuditPort,
  ) {}

  // ─── User search & inspection ─────────────────────────────────

  async searchUsers(filter: {
    query?: string;
    role?: 'USER' | 'ADMIN' | 'SUPER_ADMIN';
    status?: 'active' | 'suspended' | 'deleted';
    cursor?: string;
    limit: number;
  }): Promise<{
    items: ReadonlyArray<{
      id: string;
      email: string;
      role: 'USER' | 'ADMIN' | 'SUPER_ADMIN';
      status: 'active' | 'suspended' | 'deleted';
      emailVerifiedAt: Date | null;
      twoFactorEnabled: boolean;
      createdAt: Date;
    }>;
    nextCursor: string | null;
  }> {
    const where = {
      ...(filter.query ? { email: { contains: filter.query, mode: 'insensitive' as const } } : {}),
      ...(filter.role ? { role: filter.role } : {}),
      ...(filter.status ? { status: filter.status } : {}),
    };
    const rows = await this.prisma.user.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: filter.limit + 1,
      ...(filter.cursor ? { cursor: { id: filter.cursor }, skip: 1 } : {}),
      select: {
        id: true,
        email: true,
        role: true,
        status: true,
        emailVerifiedAt: true,
        twoFactorEnabled: true,
        createdAt: true,
      },
    });
    const hasMore = rows.length > filter.limit;
    const items = hasMore ? rows.slice(0, filter.limit) : rows;
    const last = items[items.length - 1];
    return {
      items,
      nextCursor: hasMore && last ? last.id : null,
    };
  }

  async getUser(userId: string): Promise<IdentityUser> {
    const user = await this.identity.getUser(userId);
    if (!user) throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User not found' });
    return user;
  }

  // ─── User mutations (audit-logged) ─────────────────────────────

  async suspendUser(input: {
    targetUserId: string;
    actorUserId: string;
    reason: string | null;
    ip: string | null;
    userAgent: string | null;
  }): Promise<{ id: string; status: 'suspended' }> {
    const target = await this.identity.getUser(input.targetUserId);
    if (!target) {
      throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User not found' });
    }
    if (target.role === 'SUPER_ADMIN' && input.actorUserId !== input.targetUserId) {
      throw new ForbiddenException({
        code: 'CANNOT_SUSPEND_SUPER_ADMIN',
        message: 'SUPER_ADMIN accounts can only be suspended by themselves',
      });
    }

    await this.prisma.user.update({
      where: { id: input.targetUserId },
      data: { status: 'suspended' },
    });
    // Revoke all sessions immediately.
    await this.prisma.session.updateMany({
      where: { userId: input.targetUserId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    const payload: AdminUserSuspendedPayload = {
      targetUserId: input.targetUserId,
      actorUserId: input.actorUserId,
      reason: input.reason,
      at: new Date().toISOString(),
    };
    this.events.emit(ADMIN_EVENTS.USER_SUSPENDED, payload);
    await this.audit.write({
      actorType: 'user',
      actorId: input.actorUserId,
      action: ADMIN_EVENTS.USER_SUSPENDED,
      targetType: 'user',
      targetId: input.targetUserId,
      ...(input.ip ? { ip: input.ip } : {}),
      ...(input.userAgent ? { userAgent: input.userAgent } : {}),
      payload: { reason: input.reason },
    });

    return { id: input.targetUserId, status: 'suspended' };
  }

  async unsuspendUser(input: {
    targetUserId: string;
    actorUserId: string;
    ip: string | null;
    userAgent: string | null;
  }): Promise<{ id: string; status: 'active' }> {
    const target = await this.identity.getUser(input.targetUserId);
    if (!target) {
      throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User not found' });
    }
    if (target.status !== 'suspended') {
      throw new ForbiddenException({
        code: 'INVALID_STATE',
        message: `Cannot unsuspend user with status ${target.status}`,
      });
    }
    await this.prisma.user.update({
      where: { id: input.targetUserId },
      data: { status: 'active' },
    });

    const payload: AdminUserUnsuspendedPayload = {
      targetUserId: input.targetUserId,
      actorUserId: input.actorUserId,
      at: new Date().toISOString(),
    };
    this.events.emit(ADMIN_EVENTS.USER_UNSUSPENDED, payload);
    await this.audit.write({
      actorType: 'user',
      actorId: input.actorUserId,
      action: ADMIN_EVENTS.USER_UNSUSPENDED,
      targetType: 'user',
      targetId: input.targetUserId,
      ...(input.ip ? { ip: input.ip } : {}),
      ...(input.userAgent ? { userAgent: input.userAgent } : {}),
      payload: {},
    });

    return { id: input.targetUserId, status: 'active' };
  }

  async forcePasswordReset(input: {
    targetUserId: string;
    actorUserId: string;
    ip: string | null;
    userAgent: string | null;
  }): Promise<{ id: string; passwordResetRequested: true }> {
    const target = await this.identity.getUser(input.targetUserId);
    if (!target) {
      throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User not found' });
    }
    // Revoke active sessions; the actual reset email is dispatched by S1
    // IDENTITY listening on auth.password.reset_requested via S2 NOTIFICATION.
    await this.prisma.session.updateMany({
      where: { userId: input.targetUserId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    const payload: AdminUserPasswordResetForcedPayload = {
      targetUserId: input.targetUserId,
      actorUserId: input.actorUserId,
      at: new Date().toISOString(),
    };
    this.events.emit(ADMIN_EVENTS.USER_PASSWORD_RESET_FORCED, payload);
    await this.audit.write({
      actorType: 'user',
      actorId: input.actorUserId,
      action: ADMIN_EVENTS.USER_PASSWORD_RESET_FORCED,
      targetType: 'user',
      targetId: input.targetUserId,
      ...(input.ip ? { ip: input.ip } : {}),
      ...(input.userAgent ? { userAgent: input.userAgent } : {}),
      payload: {},
    });

    return { id: input.targetUserId, passwordResetRequested: true };
  }

  async deleteUser(input: {
    targetUserId: string;
    actorUserId: string;
    actorRole: 'ADMIN' | 'SUPER_ADMIN';
    twoFactorVerified: boolean;
    ip: string | null;
    userAgent: string | null;
  }): Promise<{ id: string; status: 'deleted' }> {
    if (input.actorRole !== 'SUPER_ADMIN') {
      throw new ForbiddenException({
        code: 'SUPER_ADMIN_REQUIRED',
        message: 'User deletion requires SUPER_ADMIN',
      });
    }
    if (!input.twoFactorVerified) {
      throw new ForbiddenException({ code: 'TWO_FACTOR_REQUIRED', message: '2FA required for delete' });
    }
    const target = await this.identity.getUser(input.targetUserId);
    if (!target) {
      throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User not found' });
    }
    if (target.role === 'SUPER_ADMIN') {
      throw new ForbiddenException({
        code: 'CANNOT_DELETE_SUPER_ADMIN',
        message: 'SUPER_ADMIN accounts cannot be deleted',
      });
    }

    await this.prisma.user.update({
      where: { id: input.targetUserId },
      data: { status: 'deleted' },
    });
    await this.prisma.session.updateMany({
      where: { userId: input.targetUserId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    const payload: AdminUserDeletedPayload = {
      targetUserId: input.targetUserId,
      actorUserId: input.actorUserId,
      at: new Date().toISOString(),
    };
    this.events.emit(ADMIN_EVENTS.USER_DELETED, payload);
    // Tombstone audit row (retain indefinitely is handled by audit service
    // for known tombstone actions; admin.user.deleted is a tombstone-class
    // event by convention — we pass retainUntil=null to be explicit).
    await this.audit.write({
      actorType: 'user',
      actorId: input.actorUserId,
      action: ADMIN_EVENTS.USER_DELETED,
      targetType: 'user',
      targetId: input.targetUserId,
      ...(input.ip ? { ip: input.ip } : {}),
      ...(input.userAgent ? { userAgent: input.userAgent } : {}),
      payload: {},
      retainUntil: null,
    });

    return { id: input.targetUserId, status: 'deleted' };
  }

  // ─── Workspace inspection ─────────────────────────────────────

  async searchWorkspaces(filter: {
    query?: string;
    cursor?: string;
    limit: number;
  }): Promise<{
    items: ReadonlyArray<{
      id: string;
      name: string;
      slug: string;
      ownerUserId: string;
      plan: string;
      createdAt: Date;
      deletedAt: Date | null;
      memberCount: number;
    }>;
    nextCursor: string | null;
  }> {
    const where = filter.query
      ? {
          OR: [
            { name: { contains: filter.query, mode: 'insensitive' as const } },
            { slug: { contains: filter.query, mode: 'insensitive' as const } },
          ],
        }
      : {};
    const rows = await this.prisma.workspace.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: filter.limit + 1,
      ...(filter.cursor ? { cursor: { id: filter.cursor }, skip: 1 } : {}),
      select: {
        id: true,
        name: true,
        slug: true,
        ownerUserId: true,
        plan: true,
        createdAt: true,
        deletedAt: true,
        _count: { select: { members: { where: { removedAt: null } } } },
      },
    });
    const hasMore = rows.length > filter.limit;
    type WorkspaceRow = (typeof rows)[number];
    const items = (hasMore ? rows.slice(0, filter.limit) : rows).map((r: WorkspaceRow) => ({
      id: r.id,
      name: r.name,
      slug: r.slug,
      ownerUserId: r.ownerUserId,
      plan: r.plan,
      createdAt: r.createdAt,
      deletedAt: r.deletedAt,
      memberCount: r._count.members,
    }));
    const last = items[items.length - 1];
    return { items, nextCursor: hasMore && last ? last.id : null };
  }

  async getWorkspaceSummary(input: {
    workspaceId: string;
    actorUserId: string;
    ip: string | null;
    userAgent: string | null;
  }): Promise<{
    workspace: WorkspaceSummary;
    seatCount: number;
    plan: string | null;
    deletedAt: Date | null;
  }> {
    const ws = await this.workspace.getWorkspace(input.workspaceId);
    if (!ws) {
      throw new NotFoundException({ code: 'WORKSPACE_NOT_FOUND', message: 'Workspace not found' });
    }
    const seatCount = await this.workspace.countActiveSeats(input.workspaceId);
    const dbRow = await this.prisma.workspace.findUnique({
      where: { id: input.workspaceId },
      select: { plan: true, deletedAt: true },
    });

    // Meta-audit: admin inspecting a workspace is a privacy-sensitive read.
    await this.audit.write({
      workspaceId: input.workspaceId,
      actorType: 'user',
      actorId: input.actorUserId,
      action: ADMIN_EVENTS.WORKSPACE_INSPECTED,
      targetType: 'workspace',
      targetId: input.workspaceId,
      ...(input.ip ? { ip: input.ip } : {}),
      ...(input.userAgent ? { userAgent: input.userAgent } : {}),
      payload: {},
    });

    return {
      workspace: ws,
      seatCount,
      plan: dbRow?.plan ?? null,
      deletedAt: dbRow?.deletedAt ?? null,
    };
  }
}
