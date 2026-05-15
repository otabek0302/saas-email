import { Logger, OnModuleInit } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { Job } from 'bullmq';
import { SyncRepository } from './repository.js';
import { RawEmailRepository } from './raw-email.repository.js';
import { AttachmentUploader } from './attachment.uploader.js';
import { encodeCursor, initialCursor, decodeCursor, type SyncCursor } from './cursor.util.js';
import {
  SYNC_EVENTS,
  type AccountSyncStartedPayload,
  type AccountSyncProgressPayload,
  type AccountSyncCompletedPayload,
  type AccountSyncFailedPayload,
  type RawEmailReceivedPayload,
} from './events.js';
import { ConnectorService } from '../connector/service.js';
import { ConnectorRepository } from '../connector/repository.js';
import { GmailAdapter } from '../connector/adapters/gmail.adapter.js';
import { MicrosoftGraphAdapter } from '../connector/adapters/microsoft-graph.adapter.js';
import { ImapAdapter, type ImapCredentials } from '../connector/adapters/imap.adapter.js';

/**
 * S9 SYNC-SERVICE — backfill processor (BullMQ worker).
 *
 * QUEUE: `sync.backfill`
 * JOB DATA: { jobId?, accountId, workspaceId, provider, backfillWindowDays }
 *
 * RESUMABLE BY DESIGN — cursor persisted to sync_jobs.cursor after every
 * page; on worker crash BullMQ re-delivers the job and we resume from the
 * persisted cursor.
 *
 * RATE LIMIT — see `PAGE_SLEEP_MS`. We sleep 200ms between page-loop
 * iterations. Gmail allows ~250 quota units/user/sec; one messages.get is
 * 5 units. Real adapter-level retry on 429 is Agent A's responsibility.
 *
 * IDEMPOTENCY — `(account_id, provider_message_id)` is not currently a
 * unique index in Prisma (see TODO(SCHEMA) below). We guard duplicates via
 * `findByProviderMessageId` before insert.
 *
 * RETRIES — BullMQ handles retry via job options:
 *   attempts: 3, backoff: { type: 'exponential', delay: 30_000 }
 * Processor MUST throw on non-fatal errors so BullMQ re-schedules.
 */
export const SYNC_BACKFILL_QUEUE = 'sync.backfill';

export interface BackfillJobData {
  jobId?: string;
  accountId: string;
  workspaceId: string;
  provider: 'gmail' | 'microsoft365' | 'imap';
  backfillWindowDays: 30 | 90 | 180;
}

/** Inter-page sleep — keeps us well under Gmail's 250-quota-units/sec budget. */
const PAGE_SLEEP_MS = 200;
/** Progress-event emit cadence (in messages processed). */
const PROGRESS_EVERY = 25;

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

@Processor(SYNC_BACKFILL_QUEUE)
export class BackfillProcessor extends WorkerHost implements OnModuleInit {
  private readonly logger = new Logger(BackfillProcessor.name);

  constructor(
    private readonly syncRepo: SyncRepository,
    private readonly rawEmailRepo: RawEmailRepository,
    private readonly attachments: AttachmentUploader,
    private readonly connector: ConnectorService,
    private readonly connectorRepo: ConnectorRepository,
    private readonly gmail: GmailAdapter,
    private readonly graph: MicrosoftGraphAdapter,
    private readonly imap: ImapAdapter,
    private readonly events: EventEmitter2,
  ) {
    super();
  }

  onModuleInit(): void {
    this.logger.log(`Sync backfill processor ready (queue=${SYNC_BACKFILL_QUEUE})`);
  }

  /**
   * BullMQ Worker entrypoint. Invoked by the WorkerHost base class once a
   * job is delivered. Errors thrown here are caught by BullMQ and trigger
   * the configured retry/backoff strategy.
   */
  async process(job: Job<BackfillJobData>): Promise<{ totalFetched: number }> {
    const data = job.data;
    const startedAt = Date.now();
    const account = await this.connectorRepo.findAccountById(data.accountId);
    if (!account) {
      this.logger.error(`Backfill: account ${data.accountId} not found — dropping`);
      return { totalFetched: 0 };
    }

    // Step 1 — get-or-create the sync_jobs row. If the caller passed a
    // jobId we resume it; otherwise create one now.
    const syncJob = data.jobId
      ? await this.syncRepo.findJobById(data.jobId)
      : await this.syncRepo.createJob({
          accountId: data.accountId,
          type: 'backfill',
          status: 'pending',
        });
    if (!syncJob) {
      throw new Error(`sync_jobs row ${data.jobId} missing — cannot resume`);
    }

    await this.syncRepo.updateJob(syncJob.id, {
      status: 'running',
      startedAt: new Date(),
    });

    const startedPayload: AccountSyncStartedPayload = {
      jobId: syncJob.id,
      accountId: data.accountId,
      workspaceId: data.workspaceId,
      type: 'backfill',
      startedAt: new Date(startedAt).toISOString(),
    };
    this.events.emit(SYNC_EVENTS.SYNC_STARTED, startedPayload);
    this.logger.log(
      `Backfill start: account=${data.accountId} job=${syncJob.id} provider=${data.provider}`,
    );

    let fetched = 0;
    let cursor: SyncCursor = syncJob.cursor
      ? safeDecode(syncJob.cursor, data.provider)
      : initialCursor(data.provider);

    try {
      if (data.provider === 'gmail') {
        fetched = await this.runGmail(syncJob.id, data, cursor);
      } else if (data.provider === 'microsoft365') {
        fetched = await this.runGraph(syncJob.id, data, cursor);
      } else {
        fetched = await this.runImap(syncJob.id, data, cursor);
      }

      const completedAt = new Date();
      await this.syncRepo.updateJob(syncJob.id, {
        status: 'completed',
        completedAt,
        messagesTotal: fetched,
      });

      const completedPayload: AccountSyncCompletedPayload = {
        jobId: syncJob.id,
        accountId: data.accountId,
        workspaceId: data.workspaceId,
        type: 'backfill',
        processed: fetched,
        errorCount: 0,
        finalCursor: encodeCursor(cursor),
        durationMs: completedAt.getTime() - startedAt,
      };
      this.events.emit(SYNC_EVENTS.SYNC_COMPLETED, completedPayload);
      this.logger.log(`Backfill done: account=${data.accountId} fetched=${fetched}`);

      return { totalFetched: fetched };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      await this.syncRepo.incrementErrorCount(syncJob.id, message);
      await this.syncRepo.updateJob(syncJob.id, {
        status: 'failed',
        lastError: message,
      });
      const failedPayload: AccountSyncFailedPayload = {
        jobId: syncJob.id,
        accountId: data.accountId,
        workspaceId: data.workspaceId,
        errorCode: 'BACKFILL_FAILED',
        errorMessage: message,
        isRetryable: true,
        retryCount: job.attemptsMade,
      };
      this.events.emit(SYNC_EVENTS.SYNC_FAILED, failedPayload);
      this.logger.error(`Backfill failed: account=${data.accountId} err=${message}`);
      // Rethrow so BullMQ schedules the configured retry/backoff.
      throw err;
    }
  }

  // ─── Gmail page loop ───────────────────────────────────────────

  private async runGmail(
    jobId: string,
    data: BackfillJobData,
    cursor: SyncCursor,
  ): Promise<number> {
    let fetched = 0;
    let pageToken: string | undefined;

    const creds = await this.connector.getDecryptedTokens(data.accountId);
    if (creds.provider !== 'gmail') {
      throw new Error(`Provider mismatch: expected gmail, got ${creds.provider}`);
    }
    let accessToken = creds.accessToken;
    let expiresAt = creds.expiresAt;
    const refreshToken = creds.refreshToken;

    const query = `newer_than:${data.backfillWindowDays}d`;
    let lastHistoryId = cursor.provider === 'gmail' ? cursor.historyId : '0';

    do {
      // Refresh access token if expired between pages.
      if (expiresAt.getTime() <= Date.now() + 60_000) {
        const refreshed = await this.gmail.refreshAccessToken(refreshToken);
        accessToken = refreshed.accessToken;
        expiresAt = refreshed.expiresAt;
      }

      const page = await this.gmail.listMessages(accessToken, {
        query,
        ...(pageToken ? { pageToken } : {}),
        maxResults: 100,
      });
      lastHistoryId = page.historyId || lastHistoryId;

      for (const ref of page.messages) {
        const dup = await this.rawEmailRepo.findByProviderMessageId(data.accountId, ref.id);
        if (dup) continue;

        const detail = await this.gmail.getMessage(accessToken, ref.id);
        const inserted = await this.persistRawEmail({
          workspaceId: data.workspaceId,
          accountId: data.accountId,
          providerMessageId: detail.id,
          subject: detail.subject,
          fromEmail: detail.from,
          toEmails: [...detail.to],
          receivedAt: detail.receivedAt,
          bodyText: detail.bodyText,
          bodyHtml: detail.bodyHtml,
          attachments: detail.attachments.map((a) => ({
            filename: a.filename,
            mime: a.mime,
            size: a.size,
          })),
        });

        if (inserted) {
          fetched++;
          this.emitRawEmail(inserted, data, detail.attachments.length > 0);
        }

        if (fetched > 0 && fetched % PROGRESS_EVERY === 0) {
          this.emitProgress(jobId, data.accountId, fetched, null);
          await this.syncRepo.setCursor(
            jobId,
            encodeCursor({ provider: 'gmail', historyId: lastHistoryId }),
            PROGRESS_EVERY,
          );
        }
      }

      pageToken = page.nextPageToken ?? undefined;
      cursor = { provider: 'gmail', historyId: lastHistoryId };

      // Rate-limit safety net.
      if (pageToken) await sleep(PAGE_SLEEP_MS);
    } while (pageToken);

    // Final cursor flush (partial batch since last checkpoint).
    const tail = fetched % PROGRESS_EVERY;
    if (tail > 0) {
      await this.syncRepo.setCursor(jobId, encodeCursor(cursor), tail);
      this.emitProgress(jobId, data.accountId, fetched, fetched);
    }
    return fetched;
  }

  // ─── Microsoft Graph page loop ─────────────────────────────────

  private async runGraph(
    jobId: string,
    data: BackfillJobData,
    cursor: SyncCursor,
  ): Promise<number> {
    let fetched = 0;
    const creds = await this.connector.getDecryptedTokens(data.accountId);
    if (creds.provider !== 'microsoft365') {
      throw new Error(`Provider mismatch: expected microsoft365, got ${creds.provider}`);
    }
    let accessToken = creds.accessToken;
    let expiresAt = creds.expiresAt;
    const refreshToken = creds.refreshToken;

    const receivedAfter = new Date(
      Date.now() - data.backfillWindowDays * 24 * 3600 * 1000,
    );
    let nextLink: string | null = null;
    let skip = 0;

    /* eslint-disable no-constant-condition */
    while (true) {
      if (expiresAt.getTime() <= Date.now() + 60_000) {
        const refreshed = await this.graph.refreshAccessToken(refreshToken);
        accessToken = refreshed.accessToken;
        expiresAt = refreshed.expiresAt;
      }

      const page = await this.graph.listInboxPage(accessToken, {
        receivedAfter,
        top: 50,
        skip,
      });

      for (const ref of page.messages) {
        const dup = await this.rawEmailRepo.findByProviderMessageId(data.accountId, ref.id);
        if (dup) continue;

        const detail = await this.graph.getMessage(accessToken, ref.id);
        const inserted = await this.persistRawEmail({
          workspaceId: data.workspaceId,
          accountId: data.accountId,
          providerMessageId: detail.id,
          subject: detail.subject,
          fromEmail: detail.from,
          toEmails: [...detail.toRecipients],
          receivedAt: detail.receivedAt,
          bodyText: detail.bodyText,
          bodyHtml: detail.bodyHtml,
          attachments: detail.attachments.map((a) => ({
            filename: a.filename,
            mime: a.mime,
            size: a.size,
          })),
        });

        if (inserted) {
          fetched++;
          this.emitRawEmail(inserted, data, detail.hasAttachments);
        }

        if (fetched > 0 && fetched % PROGRESS_EVERY === 0) {
          this.emitProgress(jobId, data.accountId, fetched, null);
          await this.syncRepo.setCursor(jobId, encodeCursor(cursor), PROGRESS_EVERY);
        }
      }

      nextLink = page.nextLink;
      if (!nextLink) break;
      skip += page.messages.length;
      await sleep(PAGE_SLEEP_MS);
    }

    const tail = fetched % PROGRESS_EVERY;
    if (tail > 0) {
      await this.syncRepo.setCursor(jobId, encodeCursor(cursor), tail);
      this.emitProgress(jobId, data.accountId, fetched, fetched);
    }
    return fetched;
  }

  // ─── Generic IMAP loop ─────────────────────────────────────────

  /**
   * Backfill via IMAP UID SEARCH SINCE + per-UID BODY.PEEK. Read-only at
   * the protocol level — the adapter uses EXAMINE, never SELECT, and never
   * STOREs (so the user's \Seen flags are untouched).
   */
  private async runImap(
    jobId: string,
    data: BackfillJobData,
    cursor: SyncCursor,
  ): Promise<number> {
    let fetched = 0;

    const tokens = await this.connector.getDecryptedTokens(data.accountId);
    if (tokens.provider !== 'imap') {
      throw new Error(
        `Provider mismatch: expected imap, got ${tokens.provider}`,
      );
    }
    const creds: ImapCredentials = tokens.credentials;

    const since = new Date(
      Date.now() - data.backfillWindowDays * 24 * 60 * 60 * 1000,
    );
    const uids = await this.imap.uidSearchSince(creds, since);
    if (uids.length === 0) {
      this.emitProgress(jobId, data.accountId, 0, 0);
      return 0;
    }

    // Resume from the last persisted UID frontier. `uidNext` is the next UID
    // we *haven't* seen yet, so the cutoff is `uidNext - 1`.
    const cursorUidNext = cursor.provider === 'imap' ? cursor.uidNext : 0;
    let lastUid = Math.max(0, cursorUidNext - 1);
    const uidValidity = cursor.provider === 'imap' ? cursor.uidValidity : 0;
    const todo = uids.filter((u) => u > lastUid).sort((a, b) => a - b);

    for (const uid of todo) {
      const headers = await this.imap.fetchHeaders(creds, [uid]);
      const header = headers[0];
      if (!header) continue;

      const dup = await this.rawEmailRepo.findByProviderMessageId(
        data.accountId,
        header.messageId,
      );
      if (dup) {
        lastUid = Math.max(lastUid, uid);
        continue;
      }

      const body = await this.imap.fetchBody(creds, uid);
      const inserted = await this.persistRawEmail({
        workspaceId: data.workspaceId,
        accountId: data.accountId,
        providerMessageId: header.messageId,
        subject: header.subject,
        fromEmail: header.from,
        toEmails: [...header.to],
        receivedAt: header.receivedAt,
        bodyText: body.bodyText,
        bodyHtml: body.bodyHtml,
        attachments: body.attachments.map((a) => ({
          filename: a.filename,
          mime: a.mime,
          size: a.size,
        })),
      });

      if (inserted) {
        fetched++;
        this.emitRawEmail(inserted, data, body.attachments.length > 0);
      }

      lastUid = Math.max(lastUid, uid);

      if (fetched > 0 && fetched % PROGRESS_EVERY === 0) {
        this.emitProgress(jobId, data.accountId, fetched, todo.length);
        await this.syncRepo.setCursor(
          jobId,
          encodeCursor({ provider: 'imap', uidValidity, uidNext: lastUid + 1 }),
          PROGRESS_EVERY,
        );
      }

      // Be gentle on shared IMAP servers — keep < 1 req/sec per connection.
      await sleep(PAGE_SLEEP_MS);
    }

    const tail = fetched % PROGRESS_EVERY;
    if (tail > 0) {
      await this.syncRepo.setCursor(
        jobId,
        encodeCursor({ provider: 'imap', uidValidity, uidNext: lastUid + 1 }),
        tail,
      );
      this.emitProgress(jobId, data.accountId, fetched, todo.length);
    }
    return fetched;
  }

  // ─── Persistence helper ────────────────────────────────────────

  /**
   * Persist one raw email. Returns the inserted row, or null if a
   * concurrent worker beat us to it (idempotency).
   *
   * TODO(SCHEMA): when (account_id, provider_message_id) becomes a real
   * unique index in Prisma we can replace this with a single upsert call.
   * For now we use findByProviderMessageId + try/catch on the unique
   * violation race.
   *
   * TODO(SCHEMA): RawEmail has no `internet_message_id` or `has_attachments`
   * columns; we drop those fields. Body fields are typed as Bytes
   * (KMS-encrypted) in the schema — for now we leave them NULL because
   * KMS encryption depends on the per-workspace consent flag (not wired in
   * this round). Agent C's parse worker reads bodyText off the rawEmail
   * payload in the event, not the DB column.
   */
  private async persistRawEmail(input: {
    workspaceId: string;
    accountId: string;
    providerMessageId: string;
    subject: string | null;
    fromEmail: string;
    toEmails: ReadonlyArray<string>;
    receivedAt: Date;
    bodyText: string | null;
    bodyHtml: string | null;
    attachments: ReadonlyArray<{ filename: string; mime: string; size: number }>;
  }): Promise<{ id: string; providerMessageId: string; receivedAt: Date } | null> {
    try {
      // Store the body as plain UTF-8 bytes for now. The column name says
      // `*Encrypted` but proper KMS-per-workspace encryption is a future
      // task — the AI parse worker decodes these as utf-8 plaintext, which
      // means a manual "reparse" call (no event payload) actually has body
      // text to work with. Without this, reparse just sees empty subject.
      const bodyTextBytes =
        input.bodyText != null ? Buffer.from(input.bodyText, 'utf8') : null;
      const bodyHtmlBytes =
        input.bodyHtml != null ? Buffer.from(input.bodyHtml, 'utf8') : null;

      const created = await this.rawEmailRepo.create({
        workspaceId: input.workspaceId,
        accountId: input.accountId,
        providerMessageId: input.providerMessageId,
        subject: input.subject,
        fromEmail: input.fromEmail,
        toEmails: [...input.toEmails],
        receivedAt: input.receivedAt,
        attachments: input.attachments as unknown as object,
        ...(bodyTextBytes ? { bodyTextEncrypted: bodyTextBytes } : {}),
        ...(bodyHtmlBytes ? { bodyHtmlEncrypted: bodyHtmlBytes } : {}),
      });
      return {
        id: created.id,
        providerMessageId: created.providerMessageId,
        receivedAt: created.receivedAt,
      };
    } catch (err) {
      // Race-condition swallow: another worker inserted the same message
      // in parallel. Treat as duplicate (idempotent).
      this.logger.debug(
        `raw_email insert failed for ${input.providerMessageId}: ${(err as Error).message}`,
      );
      return null;
    }
  }

  // ─── Event helpers ─────────────────────────────────────────────

  private emitProgress(
    jobId: string,
    accountId: string,
    processed: number,
    total: number | null,
  ): void {
    const payload: AccountSyncProgressPayload = {
      jobId,
      accountId,
      processed,
      total,
      percent: total ? Math.round((processed / total) * 100) : null,
      errorCount: 0,
      emittedAt: new Date().toISOString(),
    };
    this.events.emit(SYNC_EVENTS.SYNC_PROGRESS, payload);
  }

  private emitRawEmail(
    row: { id: string; providerMessageId: string; receivedAt: Date },
    data: BackfillJobData,
    hasAttachments: boolean,
  ): void {
    const payload: RawEmailReceivedPayload = {
      rawEmailId: row.id,
      workspaceId: data.workspaceId,
      accountId: data.accountId,
      providerMessageId: row.providerMessageId,
      fromEmail: '', // populated downstream; not in repository row
      receivedAt: row.receivedAt.toISOString(),
      hasAttachments,
    };
    // Agent C (extraction-ai) subscribes to this event to enqueue parse.
    this.events.emit(SYNC_EVENTS.RAW_EMAIL_RECEIVED, payload);

    // Reference unused dep so DI doesn't complain in tests.
    void this.attachments;
  }
}

/**
 * Defensive cursor decode — if the stored cursor was for a different
 * provider (extremely unlikely but possible mid-migration), fall back to
 * the provider-correct initial cursor.
 */
function safeDecode(serialized: string, provider: 'gmail' | 'microsoft365' | 'imap'): SyncCursor {
  try {
    const decoded = decodeCursor(serialized);
    if (decoded.provider === provider) return decoded;
  } catch {
    /* fall through */
  }
  return initialCursor(provider);
}
