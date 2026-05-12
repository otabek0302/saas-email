import { Injectable, Logger } from '@nestjs/common';
import { AuditRepository } from './repository.js';
import { AUDIT_META_EVENTS } from './events.js';
import { AuditService } from './service.js';

/**
 * S4 AUDIT-SERVICE — TASK-052 GDPR portability export.
 *
 * Streams the actor's audit log as CSV. The full implementation will:
 *   1. Enqueue a BullMQ job (`audit.portability.export`)
 *   2. Worker streams rows from `streamForActor` into a CSV file
 *   3. Upload to Cloudinary / signed S3 URL
 *   4. Email the user via S2 notification (signed link, 24h TTL)
 *   5. Write `audit.export.requested` row (meta-audit)
 *
 * For the skeleton we return `{ status: 'queued' }` and emit the
 * meta-audit so audit visibility works end-to-end.
 */
@Injectable()
export class PortabilityService {
  private readonly logger = new Logger(PortabilityService.name);

  constructor(
    private readonly repo: AuditRepository,
    private readonly audit: AuditService,
  ) {}

  async exportForActor(actorId: string): Promise<{ status: 'queued'; jobId: string }> {
    // Meta-audit: portability export was requested.
    await this.audit.write({
      actorType: 'user',
      actorId,
      action: AUDIT_META_EVENTS.AUDIT_EXPORT_REQUESTED,
      targetType: 'user',
      targetId: actorId,
      payload: { format: 'csv' },
    });

    // TODO(TASK-052): full CSV streaming impl. Wire BullMQ producer +
    // worker, signed URL upload, email notification.
    const jobId = `audit-export-${actorId}-${Date.now()}`;
    this.logger.log(`Portability export queued: ${jobId}`);
    return { status: 'queued', jobId };
  }

  /**
   * Internal helper exposed for the worker. Returns an async iterable
   * of rows. CSV formatting happens in the worker so the controller
   * surface stays free of streaming concerns.
   *
   * TODO(TASK-052): replace shape with a CSV-row generator.
   */
  streamRows(actorId: string): AsyncIterable<unknown> {
    return this.repo.streamForActor(actorId);
  }
}
