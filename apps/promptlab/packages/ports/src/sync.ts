/**
 * SyncPort — S9 SYNC-SERVICE contract.
 * Consumed by S10 (queries indexed messages), S13 (admin health).
 */

export interface SyncJobSnapshot {
  id: string;
  accountId: string;
  type: 'backfill' | 'incremental';
  status: 'pending' | 'running' | 'paused' | 'completed' | 'failed';
  processed: number;
  total: number | null;
  errorCount: number;
}

export interface RawEmailRef {
  id: string;
  workspaceId: string;
  accountId: string;
  subject: string | null;
  fromEmail: string;
  receivedAt: Date;
  hasAttachments: boolean;
}

export interface SyncPort {
  enqueueBackfill(accountId: string, windowDays: 30 | 90 | 180): Promise<{ jobId: string }>;
  getJob(id: string): Promise<SyncJobSnapshot | null>;
  pauseAccount(accountId: string): Promise<void>;
  resumeAccount(accountId: string): Promise<void>;
  getRawEmail(id: string): Promise<RawEmailRef | null>;
}
