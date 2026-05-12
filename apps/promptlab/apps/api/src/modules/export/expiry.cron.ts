import { Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ExportRepository } from './repository.js';
import { EXPORT_EVENTS, type ExportExpiredPayload } from './events.js';

/**
 * S12 EXPORT-SERVICE — expiry sweeper (TASK-102).
 *
 * Worker spec §4: signed URLs expire 24h after generation. After expiry
 * we MUST:
 *   1. Flip status to `expired`
 *   2. Nullify fileUrl (so the client never sees a stale URL)
 *   3. Emit `export.expired` for the audit log
 *
 * Schedule: every 5 minutes via @nestjs/schedule (wired in TASK-102).
 * For now this class exposes `sweep()` as a callable method so the cron
 * decorator can be added separately.
 */
@Injectable()
export class ExpiryCron {
  private readonly logger = new Logger(ExpiryCron.name);

  constructor(
    private readonly repo: ExportRepository,
    private readonly events: EventEmitter2,
  ) {}

  /**
   * Process up to `batchSize` overdue rows. Returns the number expired.
   * Idempotent: re-sweeping already-expired rows is a no-op because we
   * filter to status=ready.
   */
  async sweep(batchSize = 200): Promise<{ expired: number }> {
    const now = new Date();
    const overdue = await this.repo.findExpired(now, batchSize);
    if (overdue.length === 0) return { expired: 0 };

    for (const row of overdue) {
      await this.repo.update(row.id, {
        status: 'expired',
        fileUrl: null,
      });
      const payload: ExportExpiredPayload = {
        exportId: row.id,
        workspaceId: row.workspaceId,
        expiredAt: now.toISOString(),
      };
      this.events.emit(EXPORT_EVENTS.EXPIRED, payload);
    }

    this.logger.log(`expiry sweep: ${overdue.length} export(s) expired`);
    return { expired: overdue.length };
  }
}
