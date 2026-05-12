/**
 * S7 WORKSPACE-SERVICE — event-name constants + payload types.
 *
 * Event names re-exported from @promptlab/events so this module is the
 * single source of truth for its own payload shapes. Subscribers in
 * S6 (PAYMENT) listen on these for seat-quantity sync.
 */
import { EVENT_NAMES } from '@promptlab/events';
import type { WorkspaceRole } from '@promptlab/types';

export const WORKSPACE_EVENTS = {
  CREATED: EVENT_NAMES.WORKSPACE_CREATED,
  SEAT_INVITED: EVENT_NAMES.WORKSPACE_SEAT_INVITED,
  SEAT_ADDED: EVENT_NAMES.WORKSPACE_SEAT_ADDED,
  SEAT_REMOVED: EVENT_NAMES.WORKSPACE_SEAT_REMOVED,
  DELETED: EVENT_NAMES.WORKSPACE_DELETED,
  RESTORED: EVENT_NAMES.WORKSPACE_RESTORED,
} as const;

// ─── Payload types ────────────────────────────────────────────────

export interface WorkspaceCreatedPayload {
  workspaceId: string;
  slug: string;
  name: string;
  ownerUserId: string;
  createdAt: string;
}

export interface WorkspaceSeatInvitedPayload {
  workspaceId: string;
  inviteId: string;
  email: string;
  role: WorkspaceRole;
  invitedByUserId: string;
  expiresAt: string;
}

export interface WorkspaceSeatAddedPayload {
  workspaceId: string;
  userId: string;
  role: WorkspaceRole;
  newSeatCount: number;
}

export interface WorkspaceSeatRemovedPayload {
  workspaceId: string;
  userId: string;
  newSeatCount: number;
}

export interface WorkspaceDeletedPayload {
  workspaceId: string;
  deletedByUserId: string;
  deletedAt: string;
}

export interface WorkspaceRestoredPayload {
  workspaceId: string;
  restoredByUserId: string;
}
