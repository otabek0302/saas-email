import { Injectable } from '@nestjs/common';
import type { ActorType, Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service.js';

/**
 * S4 AUDIT-SERVICE — repository.
 *
 * HARD CONTRACT: `audit_events` is APPEND-ONLY.
 *   - This repository EXPOSES only INSERT and SELECT operations.
 *   - There is NO update() or delete() method by design.
 *   - A Postgres trigger blocks UPDATE/DELETE at the DB level
 *     (see TASK-001 schema / `audit_events_append_only_trg`).
 *   - The retention cron does NOT call delete here — it archives
 *     to cold storage then drops partitioned tables (handled by
 *     pg_partman in TASK-050).
 */

export interface AuditInsert {
  workspaceId: string | null;
  actorType: ActorType;
  actorId: string | null;
  action: string;
  targetType: string;
  targetId: string | null;
  ip: string | null;
  userAgent: string | null;
  payload: Prisma.JsonObject;
  retainUntil: Date | null;
}

export interface AuditListFilter {
  workspaceId?: string;
  actorId?: string;
  action?: string;
  dateFrom?: Date;
  dateTo?: Date;
  cursor?: string;
  limit: number;
}

@Injectable()
export class AuditRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * APPEND-ONLY insert. The only write path into audit_events.
   */
  async insert(entry: AuditInsert): Promise<{ id: string }> {
    const data: Prisma.AuditEventUncheckedCreateInput = {
      actorType: entry.actorType,
      action: entry.action,
      targetType: entry.targetType,
      payload: entry.payload,
      retainUntil: entry.retainUntil,
    };
    if (entry.workspaceId !== null) data.workspaceId = entry.workspaceId;
    if (entry.actorId !== null) data.actorId = entry.actorId;
    if (entry.targetId !== null) data.targetId = entry.targetId;
    if (entry.ip !== null) data.ip = entry.ip;
    if (entry.userAgent !== null) data.userAgent = entry.userAgent;
    const row = await this.prisma.auditEvent.create({
      data,
      select: { id: true },
    });
    return { id: row.id };
  }

  /**
   * Read self audit (scoped by actor_id). Always paginated.
   */
  async listForActor(actorId: string, filter: AuditListFilter) {
    const where: Prisma.AuditEventWhereInput = {
      actorId,
      ...(filter.action ? { action: filter.action } : {}),
      ...(filter.dateFrom || filter.dateTo
        ? {
            createdAt: {
              ...(filter.dateFrom ? { gte: filter.dateFrom } : {}),
              ...(filter.dateTo ? { lte: filter.dateTo } : {}),
            },
          }
        : {}),
    };
    return this.prisma.auditEvent.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: filter.limit,
      ...(filter.cursor ? { cursor: { id: filter.cursor }, skip: 1 } : {}),
    });
  }

  /**
   * Read workspace audit (scoped by workspace_id).
   * Caller MUST enforce owner/admin RBAC before calling.
   */
  async listForWorkspace(workspaceId: string, filter: AuditListFilter) {
    const where: Prisma.AuditEventWhereInput = {
      workspaceId,
      ...(filter.action ? { action: filter.action } : {}),
      ...(filter.actorId ? { actorId: filter.actorId } : {}),
      ...(filter.dateFrom || filter.dateTo
        ? {
            createdAt: {
              ...(filter.dateFrom ? { gte: filter.dateFrom } : {}),
              ...(filter.dateTo ? { lte: filter.dateTo } : {}),
            },
          }
        : {}),
    };
    return this.prisma.auditEvent.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: filter.limit,
      ...(filter.cursor ? { cursor: { id: filter.cursor }, skip: 1 } : {}),
    });
  }

  /**
   * Stream rows for portability export (GDPR). Generator-style so the
   * CSV streamer never loads the whole result set into memory.
   *
   * TODO(TASK-052): wire to Prisma's queryRaw with cursor pagination
   * for true streaming. Current implementation pages in chunks.
   */
  async *streamForActor(actorId: string, chunkSize = 500): AsyncIterable<unknown> {
    let cursor: string | undefined;
    for (;;) {
      const batch = await this.prisma.auditEvent.findMany({
        where: { actorId },
        orderBy: { createdAt: 'asc' },
        take: chunkSize,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      });
      if (batch.length === 0) break;
      for (const row of batch) yield row;
      const last = batch[batch.length - 1];
      if (!last) break;
      cursor = last.id;
      if (batch.length < chunkSize) break;
    }
  }
}
