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
 */
export const CONNECTOR_EVENTS = {
  ACCOUNT_CONNECTED: EVENT_NAMES.ACCOUNT_CONNECTED,
  ACCOUNT_DISCONNECTED: EVENT_NAMES.ACCOUNT_DISCONNECTED,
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

/** Emitted by ConnectorService.disconnectAccount. */
export interface AccountDisconnectedPayload {
  accountId: string;
  workspaceId: string;
  provider: ConnectorProvider;
  email: string;
  reason: string;
  disconnectedByUserId: string;
  disconnectedAt: string;
}
