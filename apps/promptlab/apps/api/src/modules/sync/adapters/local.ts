import type { SyncPort } from '@promptlab/ports/sync.js';
import { SyncService } from '../service.js';

/**
 * Local in-process adapter — binds SyncService → SyncPort.
 *
 * Compose-root imports this when wiring sibling modules that depend on
 * the SyncPort interface (e.g. S10 EXTRACTION-AI reads raw-email refs,
 * S13 ADMIN surfaces health).
 *
 * When S9 is extracted out of the monolith, swap this with a remote
 * HTTP/gRPC adapter at the same import path.
 */
export const localSyncAdapter = (service: SyncService): SyncPort => ({
  enqueueBackfill: (accountId, windowDays) => service.enqueueBackfill(accountId, windowDays),
  getJob: (id) => service.getJob(id),
  pauseAccount: (accountId) => service.pauseAccount(accountId),
  resumeAccount: (accountId) => service.resumeAccount(accountId),
  getRawEmail: (id) => service.getRawEmail(id),
});

export const SYNC_PORT = Symbol.for('SyncPort');
