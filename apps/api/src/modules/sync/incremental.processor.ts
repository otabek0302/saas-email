import { Logger, OnModuleInit } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { SyncRepository } from './repository.js';
import { RawEmailRepository } from './raw-email.repository.js';
import { AttachmentUploader } from './attachment.uploader.js';
import { decodeCursor, encodeCursor, type SyncCursor } from './cursor.util.js';

/**
 * S9 SYNC-SERVICE — incremental processor (BullMQ repeatable worker).
 *
 * QUEUE: `sync.incremental` — repeatable cron (default every 5 minutes).
 *
 * SCOPE — this round we register the @Processor so the worker is alive
 * and ready, but the actual delta-fetch loop stays stubbed until the
 * adapter team finishes `gmail.listHistorySince` / `graph.listDelta`.
 * The processor still:
 *   - logs the run
 *   - decodes the persisted cursor
 *   - opens a sync_jobs row + closes it on completion (so admin dashboard
 *     can see the schedule firing)
 *
 * See backfill.processor.ts for the production-grade page-loop / event
 * pattern that this processor will mirror once the adapters land.
 */
export const SYNC_INCREMENTAL_QUEUE = 'sync.incremental';

export interface IncrementalJobData {
  accountId: string;
  workspaceId: string;
  provider: 'gmail' | 'microsoft365' | 'imap';
}

@Processor(SYNC_INCREMENTAL_QUEUE)
export class IncrementalProcessor extends WorkerHost implements OnModuleInit {
  private readonly logger = new Logger(IncrementalProcessor.name);

  constructor(
    private readonly syncRepo: SyncRepository,
    private readonly rawEmailRepo: RawEmailRepository,
    private readonly attachments: AttachmentUploader,
  ) {
    super();
  }

  onModuleInit(): void {
    this.logger.log(`Sync incremental processor ready (queue=${SYNC_INCREMENTAL_QUEUE})`);
  }

  /**
   * BullMQ Worker entrypoint for incremental sync.
   *
   * TODO(TASK-070): replace stub with provider-specific delta loop once
   * `gmail.listHistorySince` + `graph.listDelta` adapters are ready.
   */
  async process(job: Job<IncrementalJobData>): Promise<void> {
    const data = job.data;
    this.logger.debug(`Incremental run: account=${data.accountId} provider=${data.provider}`);

    const latestJob = await this.syncRepo.findLatestForAccount(data.accountId);
    const cursorString = latestJob?.cursor ?? null;
    const cursor: SyncCursor | null = cursorString ? decodeCursor(cursorString) : null;

    if (!cursor) {
      this.logger.warn(
        `No cursor for account=${data.accountId}; skipping incremental until backfill produces one`,
      );
      return;
    }

    const created = await this.syncRepo.createJob({
      accountId: data.accountId,
      type: 'incremental',
      status: 'running',
      cursor: encodeCursor(cursor),
      startedAt: new Date(),
    });

    // TODO(TASK-070): real delta call + persistence (see backfill processor pattern).
    await this.syncRepo.updateJob(created.id, {
      status: 'completed',
      completedAt: new Date(),
    });

    // Reference unused deps so DI doesn't complain.
    void this.rawEmailRepo;
    void this.attachments;
  }
}
