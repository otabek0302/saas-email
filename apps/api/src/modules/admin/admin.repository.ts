import { Injectable } from '@nestjs/common';
import type { Plan, Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service.js';

/**
 * S13 ADMIN-SERVICE — read-mostly Prisma data access.
 *
 * Lives inside the admin module because cross-cutting admin reads
 * span tables owned by other modules (users, workspaces, audit
 * events, feature flags). For admin reporting we accept the
 * narrowly-scoped cross-table reads; mutations stay isolated to
 * tables the admin module legitimately owns (feature flags) or go
 * through events for the rest (user suspension).
 */
@Injectable()
export class AdminRepository {
  constructor(private readonly prisma: PrismaService) {}

  // ─── users ──────────────────────────────────────────────────────
  async listUsers(params: {
    skip: number;
    take: number;
    search?: string;
  }) {
    const where: Prisma.UserWhereInput = params.search
      ? {
          OR: [
            { email: { contains: params.search, mode: 'insensitive' } },
            { firstName: { contains: params.search, mode: 'insensitive' } },
            { lastName: { contains: params.search, mode: 'insensitive' } },
          ],
        }
      : {};
    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: params.skip,
        take: params.take,
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          role: true,
          status: true,
          emailVerifiedAt: true,
          createdAt: true,
        },
      }),
      this.prisma.user.count({ where }),
    ]);
    return { items, total };
  }

  async findUserById(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        status: true,
        emailVerifiedAt: true,
        twoFactorEnabled: true,
        language: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    if (!user) return null;

    // Single-user app: each user owns exactly one workspace, auto-created
    // on signup. The plan lives on Workspace; Subscription mirrors it.
    const workspace = await this.prisma.workspace.findFirst({
      where: { ownerUserId: id, deletedAt: null },
      orderBy: { createdAt: 'asc' },
      select: { id: true, plan: true },
    });

    return {
      ...user,
      ownedWorkspaceId: workspace?.id ?? null,
      plan: workspace?.plan ?? null,
    };
  }

  setUserStatus(id: string, status: 'active' | 'suspended' | 'deleted') {
    return this.prisma.user.update({
      where: { id },
      data: { status },
      select: { id: true, status: true },
    });
  }

  /**
   * Update the plan on the user's owned workspace + matching Subscription
   * row (if one exists — Subscription is created lazily by the billing
   * service on first checkout). Done in a single transaction so the two
   * tables can't drift.
   */
  async updateUserPlan(userId: string, plan: Plan): Promise<{ workspaceId: string; plan: Plan } | null> {
    const workspace = await this.prisma.workspace.findFirst({
      where: { ownerUserId: userId, deletedAt: null },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    if (!workspace) return null;

    await this.prisma.$transaction([
      this.prisma.workspace.update({
        where: { id: workspace.id },
        data: { plan },
      }),
      // Subscription is per-workspace and may not exist yet. Use
      // updateMany so we don't throw when it's missing (admin overrides
      // can happen before the user has ever hit checkout).
      this.prisma.subscription.updateMany({
        where: { workspaceId: workspace.id },
        data: { plan },
      }),
    ]);

    return { workspaceId: workspace.id, plan };
  }

  /**
   * Soft-delete: mark user as deleted and soft-delete owned workspaces.
   * Sessions are revoked so an in-flight token can't keep them online.
   */
  async softDeleteUser(userId: string): Promise<void> {
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: { status: 'deleted' },
      }),
      this.prisma.workspace.updateMany({
        where: { ownerUserId: userId, deletedAt: null },
        data: { deletedAt: now },
      }),
      this.prisma.session.deleteMany({ where: { userId } }),
    ]);
  }

  // ─── workspaces ─────────────────────────────────────────────────
  async listWorkspaces(params: { skip: number; take: number; search?: string }) {
    const where: Prisma.WorkspaceWhereInput = params.search
      ? {
          OR: [
            { name: { contains: params.search, mode: 'insensitive' } },
            { slug: { contains: params.search, mode: 'insensitive' } },
          ],
        }
      : {};
    const [items, total] = await Promise.all([
      this.prisma.workspace.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: params.skip,
        take: params.take,
        select: {
          id: true,
          name: true,
          slug: true,
          plan: true,
          ownerUserId: true,
          createdAt: true,
          deletedAt: true,
        },
      }),
      this.prisma.workspace.count({ where }),
    ]);
    return { items, total };
  }

  // ─── audit ──────────────────────────────────────────────────────
  async listAudit(params: {
    skip: number;
    take: number;
    action?: string;
    actorId?: string;
  }) {
    const where: Prisma.AuditEventWhereInput = {
      ...(params.action ? { action: params.action } : {}),
      ...(params.actorId ? { actorId: params.actorId } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.auditEvent.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: params.skip,
        take: params.take,
      }),
      this.prisma.auditEvent.count({ where }),
    ]);
    return { items, total };
  }

  // ─── feature flags ──────────────────────────────────────────────
  listFeatureFlags() {
    return this.prisma.featureFlag.findMany({ orderBy: { key: 'asc' } });
  }

  findFeatureFlag(key: string) {
    return this.prisma.featureFlag.findUnique({ where: { key } });
  }

  upsertFeatureFlagDefault(key: string, enabled: boolean) {
    return this.prisma.featureFlag.upsert({
      where: { key },
      update: { defaultEnabled: enabled },
      create: { key, defaultEnabled: enabled },
    });
  }

  // ─── KPI snapshot for dashboard ─────────────────────────────────
  async kpiSnapshot() {
    const [totalUsers, activeUsers, suspendedUsers, totalWorkspaces, recentSignups] =
      await Promise.all([
        this.prisma.user.count(),
        this.prisma.user.count({ where: { status: 'active' } }),
        this.prisma.user.count({ where: { status: 'suspended' } }),
        this.prisma.workspace.count({ where: { deletedAt: null } }),
        this.prisma.user.count({
          where: {
            createdAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
          },
        }),
      ]);
    return {
      totalUsers,
      activeUsers,
      suspendedUsers,
      totalWorkspaces,
      recentSignups,
    };
  }
}
