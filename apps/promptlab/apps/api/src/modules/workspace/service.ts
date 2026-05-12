import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import type { Workspace, WorkspaceMember } from '@prisma/client';
import type { WorkspaceRole } from '@promptlab/types';
import { EVENT_NAMES } from '@promptlab/events';
import { WorkspaceRepository } from './repository.js';
import { resolveUniqueSlug } from './slug.util.js';
import {
  WORKSPACE_EVENTS,
  type WorkspaceCreatedPayload,
  type WorkspaceDeletedPayload,
  type WorkspaceSeatAddedPayload,
  type WorkspaceSeatRemovedPayload,
} from './events.js';

export interface CreateWorkspaceInput {
  name: string;
  ownerUserId: string;
}

export interface DeleteWorkspaceInput {
  workspaceId: string;
  actorUserId: string;
  twoFactorVerified: boolean;
}

/**
 * S7 WORKSPACE-SERVICE — owner of workspace CRUD (TASK-020),
 * membership (TASK-021), and seat invite orchestration (TASK-022).
 *
 * Listens on `auth.user.signed_up` to auto-create personal workspace.
 */
@Injectable()
export class WorkspaceService {
  constructor(
    private readonly repo: WorkspaceRepository,
    private readonly events: EventEmitter2,
  ) {}

  // ─── TASK-020 CRUD ────────────────────────────────────────────

  async createWorkspace(input: CreateWorkspaceInput): Promise<Workspace> {
    const slug = await resolveUniqueSlug(input.name, (s) => this.repo.slugAvailable(s));
    const workspace = await this.repo.create({
      name: input.name,
      slug,
      ownerUserId: input.ownerUserId,
    });
    await this.repo.addMember(workspace.id, input.ownerUserId, 'workspace_owner');

    const payload: WorkspaceCreatedPayload = {
      workspaceId: workspace.id,
      slug: workspace.slug,
      name: workspace.name,
      ownerUserId: workspace.ownerUserId,
      createdAt: workspace.createdAt.toISOString(),
    };
    this.events.emit(WORKSPACE_EVENTS.CREATED, payload);
    return workspace;
  }

  async listWorkspacesForUser(userId: string): Promise<Workspace[]> {
    return this.repo.findManyForUser(userId);
  }

  async getWorkspace(id: string): Promise<Workspace> {
    const ws = await this.repo.findById(id);
    if (!ws) throw new NotFoundException('workspace_not_found');
    return ws;
  }

  // deleteWorkspace removed with Process-C — workspace deletion is
  // out-of-spec. Re-add if/when product wants a 2FA-gated delete flow.

  // ─── TASK-021 Membership ──────────────────────────────────────

  async listMembers(workspaceId: string): Promise<WorkspaceMember[]> {
    return this.repo.listMembers(workspaceId);
  }

  async updateMemberRole(
    workspaceId: string,
    userId: string,
    role: WorkspaceRole,
    actorUserId: string,
  ): Promise<WorkspaceMember> {
    const actor = await this.repo.findMember(workspaceId, actorUserId);
    if (!actor || !canManageMembers(actor.role as WorkspaceRole)) {
      throw new ForbiddenException('insufficient_role');
    }
    return this.repo.updateMemberRole(workspaceId, userId, role);
  }

  async removeMember(
    workspaceId: string,
    userId: string,
    actorUserId: string,
  ): Promise<void> {
    const actor = await this.repo.findMember(workspaceId, actorUserId);
    if (!actor || !canManageMembers(actor.role as WorkspaceRole)) {
      throw new ForbiddenException('insufficient_role');
    }
    await this.repo.removeMember(workspaceId, userId);
    const newSeatCount = await this.repo.countActiveMembers(workspaceId);
    const payload: WorkspaceSeatRemovedPayload = {
      workspaceId,
      userId,
      newSeatCount,
    };
    this.events.emit(WORKSPACE_EVENTS.SEAT_REMOVED, payload);
  }

  // ─── Membership resolution (port-facing) ──────────────────────

  async getMembership(workspaceId: string, userId: string): Promise<WorkspaceMember | null> {
    return this.repo.findMember(workspaceId, userId);
  }

  async countActiveSeats(workspaceId: string): Promise<number> {
    return this.repo.countActiveMembers(workspaceId);
  }

  // ─── Event listeners ──────────────────────────────────────────

  /**
   * Auto-provision personal workspace on signup (HARD CONTRACT).
   */
  @OnEvent(EVENT_NAMES.AUTH_USER_SIGNED_UP)
  async onUserSignedUp(payload: { userId: string; email: string }): Promise<void> {
    const baseName = payload.email.split('@')[0] ?? 'workspace';
    try {
      await this.createWorkspace({
        name: `${baseName}'s workspace`,
        ownerUserId: payload.userId,
      });
    } catch {
      // TODO(TASK-020) — structured logging when logger is wired.
      // Swallow to avoid blocking signup if workspace creation fails.
    }
  }

  // ─── Seat-added emission for the seat sync contract ───────────

  emitSeatAdded(payload: WorkspaceSeatAddedPayload): void {
    this.events.emit(WORKSPACE_EVENTS.SEAT_ADDED, payload);
  }
}

function canManageMembers(role: WorkspaceRole): boolean {
  return role === 'workspace_owner' || role === 'workspace_admin';
}
