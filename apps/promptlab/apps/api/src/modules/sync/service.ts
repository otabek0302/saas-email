import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import type { SyncPort, SyncJobSnapshot, RawEmailRef } from '@promptlab/ports/sync.js';
import { SyncRepository } from './repository.js';
import { RawEmailRepository } from './raw-email.repository.js';

/**
 * S9 SYNC-SERVICE — concrete implementation of SyncPort.
 *
 * Bound in compose-root via adapters/local.ts.
 *
 * Responsibilities:
 *   - Enqueue backfill jobs on first connect / window change
 *   - Pause / resume an account's queued + running jobs
 *   - Expose job snapshots + history to UI + admin
 *   - Surface raw-email refs to S10 EXTRACTION-AI consumers
 *
 * The actual message-pulling work happens in BackfillProcessor /
 * IncrementalProcessor (BullMQ workers). This service is the control
 * plane only.
 */
@Injectable()
export class SyncService implements SyncPort {
  private readonly logger = new Logger(SyncService.name);

  constructor(
    private readonly repo: SyncRepository,
    private readonly rawEmailRepo: RawEmailRepository,
  ) {}

  // ─── SyncPort surface ──────────────────────────────────────────

  async enqueueBackfill(accountId: string, windowDays: 30 | 90 | 180): Promise<{ jobId: string }> {
    // Guard against double-enqueue — if there's already an active backfill, return it.
    const existing = await this.repo.findLatestActiveForAccount(accountId);
    if (existing && existing.type === 'backfill') {
      return { jobId: existing.id };
    }

    const job = await this.repo.createJob({
      accountId,
      type: 'backfill',
      status: 'pending',
    });

    // TODO(TASK-070): queue.add('sync.backfill', { jobId, accountId, windowDays })
    // with attempts=3 and backoff { type: 'exponential', delay: 30_000 }.
    this.logger.debug(`Enqueued backfill stub: account=${accountId} window=${windowDays} job=${job.id}`);
    return { jobId: job.id };
  }

  async getJob(id: string): Promise<SyncJobSnapshot | null> {
    const job = await this.repo.findJobById(id);
    return job ? this.toSnapshot(job) : null;
  }

  async pauseAccount(accountId: string): Promise<void> {
    await this.repo.pauseActiveJobsForAccount(accountId);
    // TODO(TASK-070): also pause BullMQ queue for this account (job.discard()).
  }

  async resumeAccount(accountId: string): Promise<void> {
    await this.repo.resumePausedJobsForAccount(accountId);
    // TODO(TASK-070): re-enqueue paused jobs into BullMQ.
  }

  async getRawEmail(id: string): Promise<RawEmailRef | null> {
    const email = await this.rawEmailRepo.findById(id);
    if (!email) return null;
    const attachments = Array.isArray(email.attachments) ? email.attachments : [];
    return {
      id: email.id,
      workspaceId: email.workspaceId,
      accountId: email.accountId,
      subject: email.subject,
      fromEmail: email.fromEmail,
      receivedAt: email.receivedAt,
      hasAttachments: attachments.length > 0,
    };
  }

  // ─── Read API surfaced to handlers ─────────────────────────────

  async getLatestJobForAccount(accountId: string): Promise<SyncJobSnapshot | null> {
    const job = await this.repo.findLatestForAccount(accountId);
    return job ? this.toSnapshot(job) : null;
  }

  async getHistoryForAccount(accountId: string, limit = 50): Promise<ReadonlyArray<SyncJobSnapshot>> {
    const jobs = await this.repo.listHistoryForAccount(accountId, limit);
    return jobs.map((j) => this.toSnapshot(j));
  }

  /**
   * Manual sync trigger — admin / user-initiated.
   * Creates an incremental job if backfill is complete, else returns
   * the in-progress backfill job.
   */
  async triggerManualSync(accountId: string): Promise<{ jobId: string }> {
    const latest = await this.repo.findLatestForAccount(accountId);
    if (latest && (latest.status === 'pending' || latest.status === 'running')) {
      throw new BadRequestException({
        code: 'SYNC_ALREADY_RUNNING',
        message: 'A sync job is already running for this account',
      });
    }
    if (!latest) {
      throw new NotFoundException({
        code: 'NO_BACKFILL_FOUND',
        message: 'Trigger a backfill first (account just connected?)',
      });
    }

    const job = await this.repo.createJob({
      accountId,
      type: 'incremental',
      status: 'pending',
      cursor: latest.cursor,
    });
    // TODO(TASK-070): queue.add('sync.incremental.manual', { jobId, accountId, ... })
    return { jobId: job.id };
  }

  // ─── helpers ───────────────────────────────────────────────────

  private toSnapshot(job: {
    id: string;
    accountId: string;
    type: 'backfill' | 'incremental';
    status: 'pending' | 'running' | 'paused' | 'completed' | 'failed';
    messagesProcessed: number;
    messagesTotal: number | null;
    errorCount: number;
  }): SyncJobSnapshot {
    return {
      id: job.id,
      accountId: job.accountId,
      type: job.type,
      status: job.status,
      processed: job.messagesProcessed,
      total: job.messagesTotal,
      errorCount: job.errorCount,
    };
  }
}
