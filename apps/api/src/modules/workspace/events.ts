/**
 * S7 WORKSPACE-SERVICE — event-name constants + payload types.
 *
 * Event names re-exported from @promptlab/events so this module is the
 * single source of truth for its own payload shapes.
 */
import { EVENT_NAMES } from '@promptlab/events';

export const WORKSPACE_EVENTS = {
  CREATED: EVENT_NAMES.WORKSPACE_CREATED,
  DELETED: EVENT_NAMES.WORKSPACE_DELETED,
} as const;

// ─── Payload types ────────────────────────────────────────────────

export interface WorkspaceCreatedPayload {
  workspaceId: string;
  slug: string;
  name: string;
  ownerUserId: string;
  createdAt: string;
}

export interface WorkspaceDeletedPayload {
  workspaceId: string;
  deletedByUserId: string;
  deletedAt: string;
}
