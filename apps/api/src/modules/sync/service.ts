import { Inject, Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectQueue } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';
import type { SyncPort, SyncJobSnapshot, RawEmailRef } from '@promptlab/ports/sync.js';
import type { ConnectorPort } from '@promptlab/ports/connector.js';
import { SyncRepository } from './repository.js';
import { RawEmailRepository } from './raw-email.repository.js';
import { SYNC_BACKFILL_QUEUE, type BackfillJobData } from './backfill.processor.js';
import { CONNECTOR_EVENTS } from '../connector/events.js';
import { CONNECTOR_PORT } from '../connector/adapters/local.js';
import type { AccountConnectedPayload } from '../connector/events.js';

/**
 * S9 SYNC-SERVICE — concrete implementation of SyncPort.
 *
 * Bound in compose-root via adapters/local.ts.
 *
 * Responsibilities:
 *   - Listen for ACCOUNT_CONNECTED and auto-enqueue a backfill job.
 *   - Enqueue backfill jobs on first connect / window change (sync port).
 *   - Pause / resume an account's queued + running jobs
 *   - Expose job snapshots + history to UI + admin
 *   - Surface raw-email refs to S10 EXTRACTION-AI consumers
 *
 * The actual message-pulling work happens in BackfillProcessor /
 * IncrementalProcessor (BullMQ workers). This service is the control
 * plane.
 */
@Injectable()
export class SyncService implements SyncPort {
  private readonly logger = new Logger(SyncService.name);

  constructor(
    private readonly repo: SyncRepository,
    private readonly rawEmailRepo: RawEmailRepository,
    @InjectQueue(SYNC_BACKFILL_QUEUE)
    private readonly backfillQueue: Queue<BackfillJobData>,
    @Inject(CONNECTOR_PORT) private readonly connector: ConnectorPort,
  ) {}

  // ─── Event listeners ───────────────────────────────────────────

  /**
   * Acknowledge a new mailbox connection without auto-enqueueing a backfill.
   *
   * Earlier this listener kicked off the backfill the moment the user
   * finished OAuth. That made the integration detail page appear to
   * "auto-sync" on first visit, which surprised users who hadn't asked
   * for it. We now wait for an explicit "Sync now" click from the
   * detail page (POST /accounts/:id/sync/trigger with periodDays).
   */
  @OnEvent(CONNECTOR_EVENTS.ACCOUNT_CONNECTED)
  async onAccountConnected(payload: AccountConnectedPayload): Promise<void> {
    this.logger.log(
      `Account connected: ${payload.accountId} (${payload.provider}). Awaiting manual sync.`,
    );
  }

  // ─── SyncPort surface ──────────────────────────────────────────

  async enqueueBackfill(accountId: string, windowDays: 30 | 90 | 180): Promise<{ jobId: string }> {
    // SyncPort signature is (accountId, windowDays). We delegate to the
    // full version with placeholders that the worker will resolve via
    // ConnectorRepository on the first DB read.
    const existing = await this.repo.findLatestActiveForAccount(accountId);
    if (existing && existing.type === 'backfill') {
      return { jobId: existing.id };
    }

    const job = await this.repo.createJob({
      accountId,
      type: 'backfill',
      status: 'pending',
    });

    // Look up workspace + provider lazily — the SyncPort contract only
    // gives us (accountId, windowDays). For the queue payload, the worker
    // re-reads from the DB anyway, so passing minimal data is fine.
    await this.backfillQueue.add(
      'backfill',
      {
        jobId: job.id,
        accountId,
        workspaceId: '', // worker re-fetches via ConnectorRepository.findAccountById
        provider: 'gmail', // worker uses account.provider from DB
        backfillWindowDays: windowDays,
      },
      {
        jobId: `bf-${accountId}-${Date.now()}`,
        attempts: 3,
        backoff: { type: 'exponential', delay: 30_000 },
      },
    );
    this.logger.debug(`Enqueued backfill via SyncPort: account=${accountId} window=${windowDays} job=${job.id}`);
    return { jobId: job.id };
  }

  /**
   * Typed wrapper used by the @OnEvent handler. Carries the full payload
   * (workspaceId, provider) so the worker doesn't have to re-fetch on the
   * first read.
   */
  async enqueueBackfillFull(input: {
    accountId: string;
    workspaceId: string;
    provider: 'gmail' | 'microsoft365' | 'imap';
    backfillWindowDays: 30 | 90 | 180;
  }): Promise<{ jobId: string }> {
    const existing = await this.repo.findLatestActiveForAccount(input.accountId);
    if (existing && existing.type === 'backfill') {
      return { jobId: existing.id };
    }

    const job = await this.repo.createJob({
      accountId: input.accountId,
      type: 'backfill',
      status: 'pending',
    });

    await this.backfillQueue.add(
      'backfill',
      {
        jobId: job.id,
        accountId: input.accountId,
        workspaceId: input.workspaceId,
        provider: input.provider,
        backfillWindowDays: input.backfillWindowDays,
      },
      {
        jobId: `bf-${input.accountId}-${Date.now()}`,
        attempts: 3,
        backoff: { type: 'exponential', delay: 30_000 },
      },
    );
    return { jobId: job.id };
  }

  async getJob(id: string): Promise<SyncJobSnapshot | null> {
    const job = await this.repo.findJobById(id);
    return job ? this.toSnapshot(job) : null;
  }

  async pauseAccount(accountId: string): Promise<void> {
    await this.repo.pauseActiveJobsForAccount(accountId);
    // TODO(TASK-072): also pause BullMQ queue for this account via job.discard()
    // and matching queue.removeJobs(`bf-${accountId}-*`).
  }

  async resumeAccount(accountId: string): Promise<void> {
    await this.repo.resumePausedJobsForAccount(accountId);
    // TODO(TASK-072): re-enqueue paused jobs into BullMQ.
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
   * Manual sync trigger — user-initiated from the integration detail page.
   *
   * If `periodDays` is provided, enqueues a FRESH backfill covering that
   * window. Otherwise, creates an incremental job from the last cursor.
   *
   * Throws SYNC_ALREADY_RUNNING when there's an in-flight job; the UI
   * should surface this as a toast.
   */
  async triggerManualSync(
    accountId: string,
    options: { periodDays?: 30 | 90 | 180 } = {},
  ): Promise<{ jobId: string }> {
    const latest = await this.repo.findLatestForAccount(accountId);
    if (latest && (latest.status === 'pending' || latest.status === 'running')) {
      throw new BadRequestException({
        code: 'SYNC_ALREADY_RUNNING',
        message: 'A sync job is already running for this account',
      });
    }

    // Explicit period → run a fresh backfill via the connector port. This
    // uses the same code path as ACCOUNT_CONNECTED, so the BullMQ worker
    // picks it up immediately.
    if (options.periodDays) {
      const account = await this.findAccount(accountId);
      return this.enqueueBackfillFull({
        accountId,
        workspaceId: account.workspaceId,
        provider: account.provider,
        backfillWindowDays: options.periodDays,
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
    // TODO(TASK-070): also push to `sync.incremental` queue once the
    // adapter-level delta calls are wired (Agent A in flight).
    return { jobId: job.id };
  }

  private async findAccount(accountId: string): Promise<{
    workspaceId: string;
    provider: 'gmail' | 'microsoft365' | 'imap';
  }> {
    const account = await this.connector.getAccount(accountId);
    if (!account) {
      throw new NotFoundException({
        code: 'ACCOUNT_NOT_FOUND',
        message: 'Account not found',
      });
    }
    return { workspaceId: account.workspaceId, provider: account.provider };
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
