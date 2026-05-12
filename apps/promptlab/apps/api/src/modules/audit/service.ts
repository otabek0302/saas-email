import { Injectable, Logger } from '@nestjs/common';
import type { AuditWrite } from '@promptlab/ports/audit.js';
import type { ActorType, Prisma } from '@prisma/client';
import {
  AUDIT_META_EVENTS,
  ROUTINE_RETENTION_DAYS,
  TOMBSTONE_EVENTS,
} from './events.js';
import { AuditRepository, type AuditListFilter } from './repository.js';

/**
 * S4 AUDIT-SERVICE — write path is APPEND-ONLY.
 *
 * Responsibilities:
 *   1. Universal sink: consume every domain event and write one row.
 *   2. Read self-audit for the actor.
 *   3. Read workspace-audit for owner/admin (with meta-audit when
 *      SUPER_ADMIN reads another workspace).
 *   4. Hand off GDPR portability export to portability.service.ts.
 */
@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly repo: AuditRepository) {}

  /**
   * Implements `AuditPort.write`. Called by sinks.ts for every domain
   * event, and directly by services that need an explicit audit row.
   *
   * Retention policy applied here:
   *   - tombstone events → retain_until = null (indefinite)
   *   - everything else  → retain_until = now + 2 years
   */
  async write(entry: AuditWrite): Promise<{ id: string }> {
    const isTombstone = (TOMBSTONE_EVENTS as readonly string[]).includes(entry.action);
    const retainUntil = isTombstone
      ? null
      : (entry.retainUntil ?? this.defaultRetentionDate());

    return this.repo.insert({
      workspaceId: entry.workspaceId ?? null,
      actorType: entry.actorType as ActorType,
      actorId: entry.actorId ?? null,
      action: entry.action,
      targetType: entry.targetType,
      targetId: entry.targetId ?? null,
      ip: entry.ip ?? null,
      userAgent: entry.userAgent ?? null,
      payload: (entry.payload ?? {}) as Prisma.JsonObject,
      retainUntil,
    });
  }

  /**
   * Self audit — scoped by actor.
   */
  async listSelf(actorId: string, filter: Omit<AuditListFilter, 'limit'> & { limit?: number }) {
    return this.repo.listForActor(actorId, {
      ...filter,
      limit: filter.limit ?? 50,
    });
  }

  /**
   * Workspace audit — caller must already have verified that
   * `requesterUserId` is owner/admin (or SUPER_ADMIN). If
   * `isCrossWorkspaceAdmin` is true we emit a meta-audit row.
   */
  async listWorkspace(
    workspaceId: string,
    requesterUserId: string,
    filter: Omit<AuditListFilter, 'limit'> & { limit?: number },
    opts: { isCrossWorkspaceAdmin: boolean; ip?: string | null; userAgent?: string | null },
  ) {
    if (opts.isCrossWorkspaceAdmin) {
      // Meta-audit: SUPER_ADMIN reading another workspace's log
      // must itself be recorded as an append-only event.
      await this.write({
        workspaceId,
        actorType: 'user',
        actorId: requesterUserId,
        action: AUDIT_META_EVENTS.AUDIT_READ_SUPER_ADMIN,
        targetType: 'workspace',
        targetId: workspaceId,
        ...(opts.ip ? { ip: opts.ip } : {}),
        ...(opts.userAgent ? { userAgent: opts.userAgent } : {}),
        payload: { filter },
      });
    }
    return this.repo.listForWorkspace(workspaceId, {
      ...filter,
      limit: filter.limit ?? 50,
    });
  }

  /**
   * Default retention: 2 years for routine events.
   */
  private defaultRetentionDate(): Date {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() + ROUTINE_RETENTION_DAYS);
    return d;
  }
}
