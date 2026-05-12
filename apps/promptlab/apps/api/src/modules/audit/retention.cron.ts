import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { AUDIT_META_EVENTS } from './events.js';
import { AuditService } from './service.js';

/**
 * S4 AUDIT-SERVICE — TASK-050 retention cron (BullMQ stub).
 *
 * Schedule: daily at 02:00 UTC.
 *
 * Behaviour:
 *   1. Identify audit_events partitions older than `retain_until`
 *      with all rows expired.
 *   2. Archive partition to cold storage (S3 + WAL-G hooks).
 *   3. DETACH PARTITION + DROP (pg_partman handles this; we just
 *      kick the procedure).
 *   4. Emit `audit.retention.purged` row.
 *
 * HARD CONTRACT: this cron NEVER issues DELETE on audit_events.
 * Removal is partition-level only. INSERT+SELECT remain the only
 * row-level operations.
 */
@Injectable()
export class AuditRetentionCron implements OnModuleInit {
  private readonly logger = new Logger(AuditRetentionCron.name);

  constructor(private readonly audit: AuditService) {}

  onModuleInit(): void {
    // TODO(TASK-050): register BullMQ repeatable job with cron
    // pattern `0 2 * * *`. Stubbed for skeleton wiring.
    this.logger.log('AuditRetentionCron scheduled (stub — wire BullMQ in TASK-050)');
  }

  /**
   * Executed by the BullMQ worker. Idempotent: re-runs are safe.
   */
  async runOnce(): Promise<{ partitionsDropped: number }> {
    this.logger.log('Audit retention sweep started');

    // TODO(TASK-050): call pg_partman `partition_data_proc` + DROP
    // PARTITION for any partition where MAX(retain_until) < now().
    // Tombstone rows (retain_until IS NULL) are skipped by definition.
    const partitionsDropped = 0;

    await this.audit.write({
      actorType: 'system',
      action: AUDIT_META_EVENTS.AUDIT_RETENTION_PURGED,
      targetType: 'audit_events',
      payload: { partitionsDropped, runAt: new Date().toISOString() },
    });

    this.logger.log(`Audit retention sweep done; partitions dropped: ${partitionsDropped}`);
    return { partitionsDropped };
  }
}
