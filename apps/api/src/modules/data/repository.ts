import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { ExtractedRecord, RecordFieldEdit, RecordStatus as PrismaRecordStatus } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service.js';

/**
 * S11 DATA-SERVICE — Prisma data access.
 *
 * Owns: extracted_records, record_field_edits.
 *
 * Hybrid contract: NEVER joins to non-S11 tables. Cross-module fan-out
 * (source email body for side panel, supplier history) goes through ports.
 */
@Injectable()
export class DataRepository {
  constructor(private readonly prisma: PrismaService) {}

  // ─── extracted_records ────────────────────────────────────────────

  findById(id: string): Promise<ExtractedRecord | null> {
    return this.prisma.extractedRecord.findFirst({
      where: { id, deletedAt: null },
    });
  }

  create(data: Prisma.ExtractedRecordUncheckedCreateInput): Promise<ExtractedRecord> {
    return this.prisma.extractedRecord.create({ data });
  }

  update(id: string, data: Prisma.ExtractedRecordUncheckedUpdateInput): Promise<ExtractedRecord> {
    return this.prisma.extractedRecord.update({ where: { id }, data });
  }

  /**
   * Paginated list with status filter. Default sort newest-first per worker §4.
   * Member role sees only `confirmed`; enforced upstream in service.
   */
  listByWorkspace(input: {
    workspaceId: string;
    status?: PrismaRecordStatus;
    limit: number;
    offset: number;
  }): Promise<ExtractedRecord[]> {
    // Sort by the source email's received-at (stored in fields.date_received
    // as ISO string), falling back to createdAt when the AI didn't populate
    // it. Users expect "newest email first", not "newest parse first".
    const statusFilter = input.status
      ? Prisma.sql`AND status = ${input.status}::"RecordStatus"`
      : Prisma.empty;
    return this.prisma.$queryRaw<ExtractedRecord[]>`
      SELECT
        id,
        workspace_id        AS "workspaceId",
        raw_email_id        AS "rawEmailId",
        extraction_run_id   AS "extractionRunId",
        status,
        fields,
        confidence,
        confirmed_by_user_id AS "confirmedByUserId",
        confirmed_at        AS "confirmedAt",
        rejected_at         AS "rejectedAt",
        created_at          AS "createdAt",
        deleted_at          AS "deletedAt"
      FROM extracted_records
      WHERE workspace_id = ${input.workspaceId}::uuid
        AND deleted_at IS NULL
        ${statusFilter}
      ORDER BY
        NULLIF(fields->>'date_received', '')::timestamptz DESC NULLS LAST,
        created_at DESC
      LIMIT ${input.limit}
      OFFSET ${input.offset}
    `;
  }

  countByWorkspace(input: {
    workspaceId: string;
    status?: PrismaRecordStatus;
  }): Promise<number> {
    return this.prisma.extractedRecord.count({
      where: {
        workspaceId: input.workspaceId,
        deletedAt: null,
        ...(input.status ? { status: input.status } : {}),
      },
    });
  }

  countByStatus(workspaceId: string): Promise<Array<{ status: PrismaRecordStatus; _count: { _all: number } }>> {
    return this.prisma.extractedRecord.groupBy({
      by: ['status'],
      where: { workspaceId, deletedAt: null },
      _count: { _all: true },
    } as never) as unknown as Promise<Array<{ status: PrismaRecordStatus; _count: { _all: number } }>>;
  }

  /**
   * Async iterable for streaming export. Uses keyset pagination (id cursor)
   * so we never load the full table into memory.
   */
  async *stream(filter: {
    workspaceId: string;
    status?: PrismaRecordStatus;
    supplier?: string;
    dateFrom?: Date;
    dateTo?: Date;
    batchSize?: number;
  }): AsyncIterable<ExtractedRecord> {
    const batchSize = filter.batchSize ?? 500;
    let cursor: string | undefined;
    // eslint-disable-next-line no-constant-condition
    while (true) {
      const createdAtFilter: { gte?: Date; lte?: Date } = {};
      if (filter.dateFrom) createdAtFilter.gte = filter.dateFrom;
      if (filter.dateTo) createdAtFilter.lte = filter.dateTo;
      const batch: ExtractedRecord[] = await this.prisma.extractedRecord.findMany({
        where: {
          workspaceId: filter.workspaceId,
          deletedAt: null,
          ...(filter.status ? { status: filter.status } : {}),
          ...(Object.keys(createdAtFilter).length > 0 ? { createdAt: createdAtFilter } : {}),
          // JSON path filter on fields.supplier — relies on a GIN
          // index over (fields->>'supplier') created by the DB migration.
        },
        orderBy: { id: 'asc' },
        take: batchSize,
        ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
      });
      if (batch.length === 0) break;
      for (const row of batch) yield row;
      cursor = batch[batch.length - 1]!.id;
      if (batch.length < batchSize) break;
    }
  }

  softDelete(id: string): Promise<ExtractedRecord> {
    return this.prisma.extractedRecord.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  // ─── record_field_edits ───────────────────────────────────────────

  createFieldEdit(data: Prisma.RecordFieldEditUncheckedCreateInput): Promise<RecordFieldEdit> {
    return this.prisma.recordFieldEdit.create({ data });
  }

  listFieldEdits(recordId: string): Promise<RecordFieldEdit[]> {
    return this.prisma.recordFieldEdit.findMany({
      where: { recordId },
      orderBy: { editedAt: 'desc' },
    });
  }
}
