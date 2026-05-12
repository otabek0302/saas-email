/**
 * WorkspacePort — S7 WORKSPACE-SERVICE contract.
 * Consumed by every workspace-scoped module to resolve membership + role.
 */

import type { WorkspaceRole } from '@promptlab/types';

export interface WorkspaceSummary {
  id: string;
  slug: string;
  name: string;
  ownerUserId: string;
  autoConfirmThreshold: number;
  llmProvider: string;
}

export interface MembershipCheck {
  workspaceId: string;
  userId: string;
  role: WorkspaceRole | null;
  isMember: boolean;
}

export interface WorkspacePort {
  getWorkspace(id: string): Promise<WorkspaceSummary | null>;
  getBySlug(slug: string): Promise<WorkspaceSummary | null>;
  checkMembership(workspaceId: string, userId: string): Promise<MembershipCheck>;
  countActiveSeats(workspaceId: string): Promise<number>;
}
