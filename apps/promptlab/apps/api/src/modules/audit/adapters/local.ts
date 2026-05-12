import { Injectable } from '@nestjs/common';
import type { AuditPort, AuditWrite } from '@promptlab/ports/audit.js';
import { AuditService } from '../service.js';

/**
 * S4 AUDIT-SERVICE — local in-process adapter.
 *
 * Wraps the live AuditService for callers that prefer to depend on
 * the `AuditPort` shape directly (compose-root). Identical behaviour
 * to AuditPortImpl; kept under adapters/ so a future Kafka-RPC
 * adapter can slot in without touching the service.
 */
@Injectable()
export class LocalAuditAdapter implements AuditPort {
  constructor(private readonly service: AuditService) {}

  write(entry: AuditWrite): Promise<{ id: string }> {
    return this.service.write(entry);
  }
}
