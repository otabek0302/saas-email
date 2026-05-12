import { Injectable } from '@nestjs/common';
import type { AuditPort, AuditWrite } from '@promptlab/ports/audit.js';
import { AuditService } from './service.js';

/**
 * S4 AUDIT-SERVICE — canonical port implementation.
 *
 * Exposed via DI under token `AUDIT_PORT`. Other modules consume this
 * (never `AuditService` directly) so the service can be extracted into
 * its own process without changing callers.
 */
@Injectable()
export class AuditPortImpl implements AuditPort {
  constructor(private readonly service: AuditService) {}

  write(entry: AuditWrite): Promise<{ id: string }> {
    return this.service.write(entry);
  }
}

export const AUDIT_PORT = Symbol('AUDIT_PORT');
