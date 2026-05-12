import { Injectable, Logger } from '@nestjs/common';
import { SyncRepository } from './repository.js';
import { RawEmailRepository } from './raw-email.repository.js';
import { AttachmentUploader } from './attachment.uploader.js';
import { decodeCursor, encodeCursor, initialCursor, type SyncCursor } from './cursor.util.js';

/**
 * S9 SYNC-SERVICE — backfill processor (BullMQ worker).
 *
 * QUEUE: `sync.backfill`
 * JOB DATA: { jobId, accountId, workspaceId, provider, backfillWindowDays }
 *
 * CONTRACT — RESUMABLE BY DESIGN:
 *   - Cursor is persisted via SyncRepository.setCursor after every batch.
 *   - On worker crash, BullMQ re-delivers the same job; processor reads
 *     the persisted cursor and resumes from there.
 *   - Idempotency: RawEmailRepository.findByProviderMessageId guards
 *     against duplicate inserts on retry.
 *
 * RATE LIMITS — backoff strategy:
 *   - Gmail: 250 quota units / user / second. Worker batches ~25
 *     get-message calls then yields. On 429 → exponential reschedule
 *     (1s → 2s → 4s → ... up to 5min) via job.moveToDelayed.
 *   - Graph: 10k requests / 10min / app. Respect Retry-After header.
 *   - IMAP: per-server; bounce off TCP-level errors with 30s minimum.
 *
 * EVENTS — emitted via in-process EventBus → reflected on SyncGateway:
 *   - account.sync.started     (once, on first start)
 *   - account.sync.progress    (every batch flush)
 *   - account.sync.completed   (final cursor persisted)
 *   - account.sync.failed      (non-retryable terminal)
 *   - raw_email.received       (per-message — drives S10 EXTRACTION-AI queue)
 *
 * Worker registration is intentionally NOT wired here. TASK-070 wires
 * this class as a BullMQ Worker once @nestjs/bullmq is added.
 */
export interface BackfillJobData {
  jobId: string;
  accountId: string;
  workspaceId: string;
  provider: 'gmail' | 'microsoft365' | 'imap';
  backfillWindowDays: 30 | 90 | 180;
}

@Injectable()
export class BackfillProcessor {
  private readonly logger = new Logger(BackfillProcessor.name);

  /** Batch size for cursor checkpointing. */
  private static readonly BATCH_SIZE = 25;

  constructor(
    private readonly syncRepo: SyncRepository,
    private readonly rawEmailRepo: RawEmailRepository,
    private readonly attachments: AttachmentUploader,
  ) {}

  /**
   * BullMQ Worker entrypoint.
   *
   * TODO(TASK-070):
   *   - Decorate with @Processor('sync.backfill') once @nestjs/bullmq lands.
   *   - Wrap try/catch → on retryable error: job.moveToDelayed(backoffMs).
   *   - On 429 / quota: read provider Retry-After + apply exponential factor.
   */
  async process(data: BackfillJobData): Promise<void> {
    this.logger.log(`Backfill start: account=${data.accountId} job=${data.jobId} provider=${data.provider}`);

    // Step 1 — mark job running, emit ACCOUNT_SYNC_STARTED.
    await this.syncRepo.updateJob(data.jobId, { status: 'running', startedAt: new Date() });
    // TODO(TASK-070): emit SYNC_EVENTS.SYNC_STARTED via EventBus.

    // Step 2 — read persisted cursor (resume) or initialize.
    const existingJob = await this.syncRepo.findJobById(data.jobId);
    const cursor: SyncCursor = existingJob?.cursor
      ? decodeCursor(existingJob.cursor)
      : initialCursor(data.provider);

    // Step 3 — drive provider-specific page loop.
    //   - Gmail   : users.messages.list with q='newer_than:Nd' + pageToken
    //   - Graph   : /me/mailFolders/Inbox/messages?$filter=receivedDateTime ge ...
    //   - IMAP    : UID SEARCH SINCE <date> → batched UID FETCH
    //
    // For each message:
    //   a. findByProviderMessageId — skip if already stored (idempotency)
    //   b. fetch detail + attachments
    //   c. (optional) attachmentUploader.upload(...) → URL into JSON column
    //   d. encrypt body fields via KMS (if extraction rule requests body)
    //   e. rawEmailRepo.create(...)
    //   f. emit RAW_EMAIL_RECEIVED → S10 EXTRACTION-AI enqueues parse run
    //
    // After every BATCH_SIZE messages:
    //   - syncRepo.setCursor(jobId, encodeCursor(latest), batchDelta)
    //   - emit ACCOUNT_SYNC_PROGRESS
    //
    // On terminal completion:
    //   - syncRepo.updateJob(... status='completed', completedAt=now)
    //   - emit ACCOUNT_SYNC_COMPLETED with finalCursor
    //
    // On retryable error (429, network):
    //   - syncRepo.incrementErrorCount(...)
    //   - throw → BullMQ schedules retry per backoff strategy
    //
    // On non-retryable error (auth revoked, scope missing):
    //   - syncRepo.updateJob(... status='failed', lastError=msg)
    //   - emit ACCOUNT_SYNC_FAILED with isRetryable=false
    //   - ConnectorPort.markStatus(accountId, 'error')
    this.logger.debug(`Backfill stub cursor=${encodeCursor(cursor)}`);

    // TODO(TASK-070): real page loop. Below is a no-op completion to
    // make the stub end cleanly during testing.
    await this.syncRepo.updateJob(data.jobId, {
      status: 'completed',
      completedAt: new Date(),
      cursor: encodeCursor(cursor),
    });
    // TODO(TASK-070): emit SYNC_EVENTS.SYNC_COMPLETED.

    // Reference (avoids unused warnings on injected deps in the stub).
    void this.rawEmailRepo;
    void this.attachments;
  }
}
