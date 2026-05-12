/**
 * Accounts feature types (TASK-063).
 *
 * Models a connected email account (Gmail/Microsoft 365/IMAP), its sync
 * history, and the inputs needed for the IMAP connect flow.
 */
import type {
  AccountStatus,
  BackfillWindow,
  ConnectorProvider,
} from '@promptlab/types';

export type { AccountStatus, BackfillWindow, ConnectorProvider };

export interface EmailAccount {
  id: string;
  workspace_id: string;
  provider: ConnectorProvider;
  email: string;
  display_name: string | null;
  status: AccountStatus;
  backfill_window: BackfillWindow;
  last_sync_at: string | null; // ISO
  last_sync_cursor: string | null;
  /** OAuth scopes granted, surfaced for the scope-review screen. */
  scopes: ReadonlyArray<string>;
  /** Set if `status === 'error'`. */
  error_message: string | null;
  /** Set if `status === 'revoked'` — show a re-auth CTA. */
  reauth_required: boolean;
  created_at: string; // ISO
}

export interface SyncEvent {
  id: string;
  account_id: string;
  started_at: string;
  finished_at: string | null;
  messages_fetched: number;
  messages_parsed: number;
  status: 'running' | 'success' | 'failed';
  error_message: string | null;
}

export interface SyncProgress {
  account_id: string;
  status: 'idle' | 'running' | 'completed' | 'error';
  messages_fetched: number;
  messages_parsed: number;
  estimated_total: number | null;
  updated_at: string;
}

export interface ImapConnectInput {
  host: string;
  port: number;
  email: string;
  password: string;
  use_ssl: boolean;
  backfill_window: BackfillWindow;
}

export interface OAuthConnectInput {
  provider: 'gmail' | 'microsoft365';
  backfill_window: BackfillWindow;
}
