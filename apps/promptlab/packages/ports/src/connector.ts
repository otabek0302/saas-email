/**
 * ConnectorPort — S8 CONNECTOR-SERVICE contract.
 * Consumed by S9 (sync needs credentials), S11 (record provenance), S13 (admin health).
 */

import type { AccountStatus, ConnectorProvider } from '@promptlab/types';

export interface EmailAccountSummary {
  id: string;
  workspaceId: string;
  provider: ConnectorProvider;
  email: string;
  status: AccountStatus;
  lastSyncAt: Date | null;
  lastSyncCursor: string | null;
}

export interface ConnectorPort {
  getAccount(id: string): Promise<EmailAccountSummary | null>;
  listForWorkspace(workspaceId: string): Promise<ReadonlyArray<EmailAccountSummary>>;
  markStatus(id: string, status: AccountStatus): Promise<void>;
}
