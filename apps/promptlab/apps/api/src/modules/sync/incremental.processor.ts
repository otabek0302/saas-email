import { Injectable, Logger } from '@nestjs/common';
import { SyncRepository } from './repository.js';
import { RawEmailRepository } from './raw-email.repository.js';
import { AttachmentUploader } from './attachment.uploader.js';
import { decodeCursor, encodeCursor, type SyncCursor } from './cursor.util.js';

/**
 * S9 SYNC-SERVICE — incremental processor (BullMQ repeatable worker).
 *
 * QUEUE: `sync.incremental` — repeatable cron (default every 5 minutes)
 * JOB DATA: { accountId, workspaceId, provider }
 *
 * CONTRACT:
 *   - Reads `email_accounts.last_sync_cursor` to know where to resume.
 *   - Pulls only NEW messages since last cursor (Gmail history.list / Graph
 *     /delta / IMAP UID SEARCH UID <N+1>:*).
 *   - Persists newly observed messages into raw_emails (idempotent).
 *   - Updates account cursor + last_sync_at after every batch.
 *
 * SPLIT FROM BACKFILL because incremental:
 *   - Runs on a fixed cadence (5 min)
 *   - Smaller batch sizes (typically <10 messages per run)
 *   - No "total" — progress is unbounded; we just emit deltas
 *
 * Failure mode: if an incremental run finds 0 messages OR errors out, we
 * still update `last_sync_at` (success) or `error_count` (failure) — the
 * next scheduled run will retry. We do NOT retry within the same job
 * instance because the cron will pick it up again shortly.
 *
 * Worker registration is intentionally NOT wired here. TASK-070 wires
 * this class as a BullMQ repeatable Worker.
 */
export interface IncrementalJobData {
  accountId: string;
  workspaceId: string;
  provider: 'gmail' | 'microsoft365' | 'imap';
}

@Injectable()
export class IncrementalProcessor {
  private readonly logger = new Logger(IncrementalProcessor.name);

  constructor(
    private readonly syncRepo: SyncRepository,
    private readonly rawEmailRepo: RawEmailRepository,
    private readonly attachments: AttachmentUploader,
  ) {}

  /**
   * BullMQ Worker entrypoint for incremental sync.
   *
   * TODO(TASK-070): decorate as @Processor('sync.incremental') and
   * register as repeatable cron with @nestjs/bullmq.
   */
  async process(data: IncrementalJobData): Promise<void> {
    this.logger.debug(`Incremental run: account=${data.accountId} provider=${data.provider}`);

    // Read the latest cursor from the most recent completed job for this account.
    const latestJob = await this.syncRepo.findLatestForAccount(data.accountId);
    const cursorString = latestJob?.cursor ?? null;
    const cursor: SyncCursor | null = cursorString ? decodeCursor(cursorString) : null;

    if (!cursor) {
      this.logger.warn(`No cursor for account=${data.accountId}; skipping incremental until backfill produces one`);
      return;
    }

    // Create a fresh sync_jobs row for this incremental run (so history is queryable).
    const job = await this.syncRepo.createJob({
      accountId: data.accountId,
      type: 'incremental',
      status: 'running',
      cursor: encodeCursor(cursor),
      startedAt: new Date(),
    });

    // TODO(TASK-070) provider-specific incremental call:
    //   gmail:        users.history.list?startHistoryId=<historyId>
    //   microsoft365: GET <deltaLink>
    //   imap:         UID SEARCH UID <uidNext>:*
    //
    // For each newly observed message:
    //   - rawEmailRepo.findByProviderMessageId (skip if duplicate)
    //   - fetch detail + attachments (read-only adapter)
    //   - rawEmailRepo.create
    //   - emit RAW_EMAIL_RECEIVED
    //
    // On batch completion:
    //   - syncRepo.setCursor with newly advanced cursor
    //   - ConnectorService.markStatus(account, 'active') if previously 'error'
    //   - Update email_accounts.last_sync_at + last_sync_cursor via ConnectorPort

    // Stub completion.
    await this.syncRepo.updateJob(job.id, {
      status: 'completed',
      completedAt: new Date(),
    });
    // TODO(TASK-070): emit SYNC_EVENTS.SYNC_COMPLETED.

    // Reference unused deps.
    void this.rawEmailRepo;
    void this.attachments;
  }
}
