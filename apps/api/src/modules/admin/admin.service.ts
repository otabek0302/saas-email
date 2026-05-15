import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { Plan } from '@prisma/client';
import { AdminRepository } from './admin.repository.js';

const ALLOWED_PLANS = ['trial', 'free', 'pro', 'enterprise', 'custom'] as const satisfies ReadonlyArray<Plan>;

/**
 * S13 ADMIN-SERVICE — orchestration layer.
 *
 * Owns admin-facing read APIs (users / workspaces / audit feed /
 * feature flags) plus a small set of state-changing actions. Every
 * mutation emits an audit event via the global event bus so the
 * AUDIT-SERVICE sinks can persist it — keeping admin observable
 * without coupling this module to the audit storage path.
 *
 * Authorization is enforced one layer up by {@link AdminGuard}; this
 * service trusts its caller has been gated already.
 */
@Injectable()
export class AdminService {
  constructor(
    private readonly repo: AdminRepository,
    @Optional()
    @Inject(EventEmitter2)
    private readonly events: EventEmitter2 | null = null,
  ) {}

  // ─── KPI snapshot ───────────────────────────────────────────────
  async getKpis(): Promise<{
    totalUsers: number;
    activeUsers: number;
    suspendedUsers: number;
    totalWorkspaces: number;
    recentSignups: number;
  }> {
    return this.repo.kpiSnapshot();
  }

  // ─── users ──────────────────────────────────────────────────────
  async listUsers(input: {
    page: number;
    limit: number;
    search?: string;
  }): Promise<{
    items: ReadonlyArray<unknown>;
    total: number;
    page: number;
    limit: number;
  }> {
    const limit = clampLimit(input.limit);
    const page = clampPage(input.page);
    const { items, total } = await this.repo.listUsers({
      skip: page * limit,
      take: limit,
      ...(input.search ? { search: input.search } : {}),
    });
    return { items, total, page, limit };
  }

  async getUser(id: string): Promise<unknown> {
    const user = await this.repo.findUserById(id);
    if (!user) {
      throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User not found' });
    }
    return user;
  }

  async setUserStatus(
    actorId: string,
    targetUserId: string,
    nextStatus: 'active' | 'suspended',
  ): Promise<{ id: string; status: string }> {
    const existing = await this.repo.findUserById(targetUserId);
    if (!existing) {
      throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User not found' });
    }
    const updated = await this.repo.setUserStatus(targetUserId, nextStatus);
    this.emit(
      nextStatus === 'suspended'
        ? 'admin.user.suspended'
        : 'admin.user.unsuspended',
      {
        actorUserId: actorId,
        targetUserId,
        previousStatus: existing.status,
        nextStatus,
      },
    );
    return updated;
  }

  async updateUserPlan(
    actorId: string,
    targetUserId: string,
    nextPlan: string,
  ): Promise<{ id: string; workspaceId: string; plan: Plan }> {
    if (!isValidPlan(nextPlan)) {
      throw new BadRequestException({
        code: 'INVALID_PLAN',
        message: `Plan must be one of: ${ALLOWED_PLANS.join(', ')}`,
      });
    }
    const existing = await this.repo.findUserById(targetUserId);
    if (!existing) {
      throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User not found' });
    }
    const result = await this.repo.updateUserPlan(targetUserId, nextPlan);
    if (!result) {
      throw new NotFoundException({
        code: 'NO_OWNED_WORKSPACE',
        message: 'User has no owned workspace to set a plan on',
      });
    }
    this.emit('admin.user.plan_changed', {
      actorUserId: actorId,
      targetUserId,
      workspaceId: result.workspaceId,
      previousPlan: existing.plan,
      nextPlan: result.plan,
    });
    return { id: targetUserId, workspaceId: result.workspaceId, plan: result.plan };
  }

  async deleteUser(
    actorId: string,
    actorRole: 'ADMIN' | 'SUPER_ADMIN',
    targetUserId: string,
  ): Promise<{ id: string; status: 'deleted' }> {
    if (actorId === targetUserId) {
      throw new ForbiddenException({
        code: 'CANNOT_DELETE_SELF',
        message: 'You cannot delete your own account',
      });
    }
    const existing = await this.repo.findUserById(targetUserId);
    if (!existing) {
      throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User not found' });
    }
    if (existing.role === 'SUPER_ADMIN') {
      throw new ForbiddenException({
        code: 'CANNOT_DELETE_SUPER_ADMIN',
        message: 'Super admins cannot be deleted from this surface',
      });
    }
    if (existing.role === 'ADMIN' && actorRole !== 'SUPER_ADMIN') {
      throw new ForbiddenException({
        code: 'INSUFFICIENT_ROLE_TO_DELETE_ADMIN',
        message: 'Only a super admin can delete an admin',
      });
    }
    await this.repo.softDeleteUser(targetUserId);
    this.emit('admin.user.deleted', {
      actorUserId: actorId,
      targetUserId,
      previousStatus: existing.status,
    });
    return { id: targetUserId, status: 'deleted' };
  }

  // ─── workspaces ─────────────────────────────────────────────────
  async listWorkspaces(input: {
    page: number;
    limit: number;
    search?: string;
  }) {
    const limit = clampLimit(input.limit);
    const page = clampPage(input.page);
    const { items, total } = await this.repo.listWorkspaces({
      skip: page * limit,
      take: limit,
      ...(input.search ? { search: input.search } : {}),
    });
    return { items, total, page, limit };
  }

  // ─── audit feed ─────────────────────────────────────────────────
  async listAudit(input: {
    page: number;
    limit: number;
    action?: string;
    actorId?: string;
  }) {
    const limit = clampLimit(input.limit);
    const page = clampPage(input.page);
    const { items, total } = await this.repo.listAudit({
      skip: page * limit,
      take: limit,
      ...(input.action ? { action: input.action } : {}),
      ...(input.actorId ? { actorId: input.actorId } : {}),
    });
    return { items, total, page, limit };
  }

  // ─── feature flags ──────────────────────────────────────────────
  listFeatureFlags() {
    return this.repo.listFeatureFlags();
  }

  async toggleFeatureFlag(
    actorId: string,
    key: string,
  ): Promise<{ key: string; defaultEnabled: boolean }> {
    const current = await this.repo.findFeatureFlag(key);
    const nextEnabled = !(current?.defaultEnabled ?? false);
    const updated = await this.repo.upsertFeatureFlagDefault(key, nextEnabled);
    this.emit('admin.feature_flag.toggled', {
      actorUserId: actorId,
      key,
      enabled: nextEnabled,
    });
    return { key: updated.key, defaultEnabled: updated.defaultEnabled };
  }

  // ─── super-admin platform overview ──────────────────────────────
  async getPlatformOverview() {
    const [kpis, flags] = await Promise.all([
      this.repo.kpiSnapshot(),
      this.repo.listFeatureFlags(),
    ]);
    return {
      kpis,
      flagCount: flags.length,
      buildVersion: process.env['BUILD_VERSION'] ?? 'dev',
      nodeEnv: process.env['NODE_ENV'] ?? 'development',
    };
  }

  // ─── helpers ────────────────────────────────────────────────────
  private emit(name: string, payload: Record<string, unknown>): void {
    if (!this.events) return;
    try {
      this.events.emit(name, payload);
    } catch {
      // event bus errors are non-fatal for the request path
    }
  }
}

function isValidPlan(value: string): value is Plan {
  return (ALLOWED_PLANS as ReadonlyArray<string>).includes(value);
}

function clampLimit(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 25;
  return Math.min(Math.floor(value), 200);
}

function clampPage(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.floor(value);
}
