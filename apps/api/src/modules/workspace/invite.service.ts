import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes, createHash } from 'node:crypto';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { WorkspaceRole } from '@promptlab/types';
import { WorkspaceRepository } from './repository.js';
import {
  WORKSPACE_EVENTS,
  type WorkspaceSeatInvitedPayload,
  type WorkspaceSeatAddedPayload,
} from './events.js';

const INVITE_TTL_HOURS = 24 * 7; // 7-day TTL per TASK-022 spec
const INVITE_TOKEN_BYTES = 32;

export interface CreateInviteInput {
  workspaceId: string;
  invitedByUserId: string;
  email: string;
  role: WorkspaceRole;
}

export interface AcceptInviteInput {
  token: string;
  userId: string;
}

/**
 * S7 — seat invite service (TASK-022).
 *
 * Owns invite token issuance (hashed at rest) + accept flow. Emits
 * workspace.seat.invited on create, workspace.seat.added on accept so
 * S6 (PAYMENT) can update Stripe `subscription.quantity` for Enterprise.
 */
@Injectable()
export class InviteService {
  constructor(
    private readonly repo: WorkspaceRepository,
    private readonly events: EventEmitter2,
  ) {}

  async createInvite(input: CreateInviteInput): Promise<{ inviteId: string; token: string }> {
    const workspace = await this.repo.findById(input.workspaceId);
    if (!workspace) throw new NotFoundException('workspace_not_found');

    const inviter = await this.repo.findMember(input.workspaceId, input.invitedByUserId);
    if (!inviter || !canInvite(inviter.role as WorkspaceRole)) {
      throw new ForbiddenException('insufficient_role');
    }

    const token = randomBytes(INVITE_TOKEN_BYTES).toString('hex');
    const tokenHash = hashToken(token);
    const expiresAt = new Date(Date.now() + INVITE_TTL_HOURS * 60 * 60 * 1000);

    const invite = await this.repo.createInvite({
      workspace: { connect: { id: input.workspaceId } },
      email: input.email.toLowerCase(),
      role: input.role,
      tokenHash,
      invitedByUserId: input.invitedByUserId,
      expiresAt,
    });

    const payload: WorkspaceSeatInvitedPayload = {
      workspaceId: input.workspaceId,
      inviteId: invite.id,
      email: invite.email,
      role: invite.role as WorkspaceRole,
      invitedByUserId: input.invitedByUserId,
      expiresAt: expiresAt.toISOString(),
    };
    this.events.emit(WORKSPACE_EVENTS.SEAT_INVITED, payload);

    return { inviteId: invite.id, token };
  }

  async acceptInvite(input: AcceptInviteInput): Promise<{ workspaceId: string }> {
    const invite = await this.repo.findInviteByTokenHash(hashToken(input.token));
    if (!invite) throw new NotFoundException('invite_not_found');
    if (invite.acceptedAt) throw new ConflictException('invite_already_accepted');
    if (invite.expiresAt < new Date()) throw new ConflictException('invite_expired');

    await this.repo.addMember(invite.workspaceId, input.userId, invite.role as WorkspaceRole);
    await this.repo.markInviteAccepted(invite.id);

    const newSeatCount = await this.repo.countActiveMembers(invite.workspaceId);
    const payload: WorkspaceSeatAddedPayload = {
      workspaceId: invite.workspaceId,
      userId: input.userId,
      role: invite.role as WorkspaceRole,
      newSeatCount,
    };
    this.events.emit(WORKSPACE_EVENTS.SEAT_ADDED, payload);

    return { workspaceId: invite.workspaceId };
  }
}

function canInvite(role: WorkspaceRole): boolean {
  return role === 'workspace_owner' || role === 'workspace_admin';
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
