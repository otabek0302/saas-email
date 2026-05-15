import { Injectable } from '@nestjs/common';
import type { Prisma, Workspace, WorkspaceMember, SeatInvite } from '@prisma/client';
import type { WorkspaceRole } from '@promptlab/types';
import { PrismaService } from '../../database/prisma.service.js';

/**
 * S7 WORKSPACE-SERVICE — data access layer.
 *
 * Only this module touches tables: workspaces, workspace_members, seat_invites.
 * Cross-module identities (userId) are plain UUID columns; no JOINs out.
 */
@Injectable()
export class WorkspaceRepository {
  constructor(private readonly prisma: PrismaService) {}

  // ─── Workspaces ────────────────────────────────────────────────

  async findById(id: string): Promise<Workspace | null> {
    return this.prisma.workspace.findFirst({ where: { id, deletedAt: null } });
  }

  async findBySlug(slug: string): Promise<Workspace | null> {
    return this.prisma.workspace.findFirst({ where: { slug, deletedAt: null } });
  }

  async findManyForUser(userId: string): Promise<Workspace[]> {
    return this.prisma.workspace.findMany({
      where: {
        deletedAt: null,
        members: { some: { userId, removedAt: null } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async slugAvailable(slug: string): Promise<boolean> {
    const existing = await this.prisma.workspace.findUnique({ where: { slug } });
    return existing === null;
  }

  async create(data: Prisma.WorkspaceCreateInput): Promise<Workspace> {
    return this.prisma.workspace.create({ data });
  }

  async update(
    id: string,
    patch: { name?: string; autoConfirmThreshold?: number },
  ): Promise<Workspace> {
    return this.prisma.workspace.update({
      where: { id },
      data: patch,
    });
  }

  async softDelete(id: string): Promise<Workspace> {
    return this.prisma.workspace.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  // ─── Members ──────────────────────────────────────────────────

  async findMember(workspaceId: string, userId: string): Promise<WorkspaceMember | null> {
    return this.prisma.workspaceMember.findFirst({
      where: { workspaceId, userId, removedAt: null },
    });
  }

  async listMembers(workspaceId: string): Promise<WorkspaceMember[]> {
    return this.prisma.workspaceMember.findMany({
      where: { workspaceId, removedAt: null },
      orderBy: { joinedAt: 'asc' },
    });
  }

  async addMember(
    workspaceId: string,
    userId: string,
    role: WorkspaceRole,
  ): Promise<WorkspaceMember> {
    return this.prisma.workspaceMember.upsert({
      where: { workspaceId_userId: { workspaceId, userId } },
      create: { workspaceId, userId, role },
      update: { role, removedAt: null },
    });
  }

  async updateMemberRole(
    workspaceId: string,
    userId: string,
    role: WorkspaceRole,
  ): Promise<WorkspaceMember> {
    return this.prisma.workspaceMember.update({
      where: { workspaceId_userId: { workspaceId, userId } },
      data: { role },
    });
  }

  async removeMember(workspaceId: string, userId: string): Promise<WorkspaceMember> {
    return this.prisma.workspaceMember.update({
      where: { workspaceId_userId: { workspaceId, userId } },
      data: { removedAt: new Date() },
    });
  }

  async countActiveMembers(workspaceId: string): Promise<number> {
    return this.prisma.workspaceMember.count({
      where: { workspaceId, removedAt: null },
    });
  }

  // ─── Invites ──────────────────────────────────────────────────

  async createInvite(data: Prisma.SeatInviteCreateInput): Promise<SeatInvite> {
    return this.prisma.seatInvite.create({ data });
  }

  async findInviteByTokenHash(tokenHash: string): Promise<SeatInvite | null> {
    return this.prisma.seatInvite.findUnique({ where: { tokenHash } });
  }

  async markInviteAccepted(id: string): Promise<SeatInvite> {
    return this.prisma.seatInvite.update({
      where: { id },
      data: { acceptedAt: new Date() },
    });
  }
}
