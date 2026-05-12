import { EVENT_NAMES } from '@promptlab/events';
import type { ConnectorProvider } from '@promptlab/types';

/**
 * S8 CONNECTOR-SERVICE — event-name constants + payload types.
 *
 * Event names re-exported from @promptlab/events so this module is the
 * single source of truth for its own payload shapes.
 *
 * Subscribers:
 *   - S6 PAYMENT — listens on ACCOUNT_CONNECTED to trigger trial 3→7 day extension
 *   - S9 SYNC    — listens on ACCOUNT_CONNECTED to enqueue initial backfill
 *   - S9 SYNC    — listens on ACCOUNT_REVOKED / ACCOUNT_DELETED to pause workers
 *   - S4 AUDIT   — listens on all for compliance trail
 */
export const CONNECTOR_EVENTS = {
  ACCOUNT_CONNECTED: EVENT_NAMES.ACCOUNT_CONNECTED,
  ACCOUNT_REVOKED: EVENT_NAMES.ACCOUNT_REVOKED,
  ACCOUNT_DISCONNECTED: EVENT_NAMES.ACCOUNT_DISCONNECTED,
  ACCOUNT_DELETED: EVENT_NAMES.ACCOUNT_DELETED,
  ACCOUNT_RESTORED: EVENT_NAMES.ACCOUNT_RESTORED,
} as const;

// ─── Payload types ────────────────────────────────────────────────

export interface AccountConnectedPayload {
  accountId: string;
  workspaceId: string;
  provider: ConnectorProvider;
  email: string;
  connectedByUserId: string;
  backfillWindowDays: 30 | 90 | 180;
  connectedAt: string;
  /// True when this is the first ever account for the workspace.
  /// S6 PAYMENT checks this flag to trigger trial 3→7 day extension.
  isFirstAccountForWorkspace: boolean;
}

export interface AccountRevokedPayload {
  accountId: string;
  workspaceId: string;
  provider: ConnectorProvider;
  reason: 'user_disconnect' | 'token_expired' | 'admin' | 'reauth_required';
  revokedAt: string;
}

export interface AccountDisconnectedPayload {
  accountId: string;
  workspaceId: string;
  disconnectedByUserId: string;
  disconnectedAt: string;
}

export interface AccountDeletedPayload {
  accountId: string;
  workspaceId: string;
  deletedByUserId: string;
  deletedAt: string;
}

export interface AccountRestoredPayload {
  accountId: string;
  workspaceId: string;
  restoredByUserId: string;
}
