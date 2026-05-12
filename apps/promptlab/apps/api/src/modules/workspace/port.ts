import { Injectable } from '@nestjs/common';
import type { MembershipCheck, WorkspacePort, WorkspaceSummary } from '@promptlab/ports';
import type { WorkspaceRole } from '@promptlab/types';
import { WorkspaceService } from './service.js';

/**
 * Concrete adapter implementing the canonical WorkspacePort from
 * @promptlab/ports. Other modules import the INTERFACE only; this
 * class is registered as the provider in compose-root.
 */
@Injectable()
export class WorkspacePortImpl implements WorkspacePort {
  constructor(private readonly service: WorkspaceService) {}

  async getWorkspace(id: string): Promise<WorkspaceSummary | null> {
    const ws = await this.service.getWorkspace(id).catch(() => null);
    if (!ws) return null;
    return toSummary(ws);
  }

  async getBySlug(_slug: string): Promise<WorkspaceSummary | null> {
    // TODO(TASK-020) — add WorkspaceService.getBySlug() once route handlers need it.
    return null;
  }

  async checkMembership(workspaceId: string, userId: string): Promise<MembershipCheck> {
    const member = await this.service.getMembership(workspaceId, userId);
    return {
      workspaceId,
      userId,
      role: (member?.role as WorkspaceRole) ?? null,
      isMember: member !== null,
    };
  }

  async countActiveSeats(workspaceId: string): Promise<number> {
    return this.service.countActiveSeats(workspaceId);
  }
}

function toSummary(ws: {
  id: string;
  slug: string;
  name: string;
  ownerUserId: string;
  autoConfirmThreshold: { toNumber(): number } | number;
  llmProvider: string;
}): WorkspaceSummary {
  const threshold =
    typeof ws.autoConfirmThreshold === 'number'
      ? ws.autoConfirmThreshold
      : ws.autoConfirmThreshold.toNumber();
  return {
    id: ws.id,
    slug: ws.slug,
    name: ws.name,
    ownerUserId: ws.ownerUserId,
    autoConfirmThreshold: threshold,
    llmProvider: ws.llmProvider,
  };
}
