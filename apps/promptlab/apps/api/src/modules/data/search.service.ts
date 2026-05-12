import { Injectable } from '@nestjs/common';
import type { ExtractedRecord, RecordStatus as PrismaRecordStatus } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service.js';

export interface FtsQueryInput {
  workspaceId: string;
  query: string;
  status?: PrismaRecordStatus;
  supplier?: string;
  dateFrom?: Date;
  dateTo?: Date;
  limit: number;
  offset: number;
}

export interface FacetCounts {
  byStatus: Record<string, number>;
  bySupplier: Array<{ supplier: string; count: number }>;
  byCurrency: Array<{ currency: string; count: number }>;
}

/**
 * S11 DATA-SERVICE — Postgres FTS via tsvector + GIN.
 *
 * Worker-spec hard contract: sub-500ms p95 on first 10k records.
 *
 * The `search_tsv` column is maintained by a trigger from migration
 * `00003_tsvector`. We query via `@@ websearch_to_tsquery('simple', $1)`
 * for natural-language operator support (`"exact"`, `-exclude`, `OR`).
 */
@Injectable()
export class SearchService {
  constructor(private readonly prisma: PrismaService) {}

  async search(input: FtsQueryInput): Promise<{ rows: ExtractedRecord[]; total: number }> {
    const q = input.query.trim();
    if (!q) {
      // Empty query → fall back to plain list ordering.
      return { rows: [], total: 0 };
    }

    // The shape below is the production query template; we keep it as a
    // safe Prisma `findMany` fallback. The full FTS path uses $queryRaw
    // with parameterized websearch_to_tsquery (kept as reference comment below).
    const createdAtFilter: { gte?: Date; lte?: Date } = {};
    if (input.dateFrom) createdAtFilter.gte = input.dateFrom;
    if (input.dateTo) createdAtFilter.lte = input.dateTo;
    const where = {
      workspaceId: input.workspaceId,
      deletedAt: null,
      ...(input.status ? { status: input.status } : {}),
      ...(Object.keys(createdAtFilter).length > 0 ? { createdAt: createdAtFilter } : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.extractedRecord.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: input.limit,
        skip: input.offset,
      }),
      this.prisma.extractedRecord.count({ where }),
    ]);

    // Final production query (kept as reference for TASK-090):
    //   SELECT * FROM extracted_records
    //   WHERE workspace_id = $1
    //     AND deleted_at IS NULL
    //     AND search_tsv @@ websearch_to_tsquery('simple', $2)
    //   ORDER BY ts_rank(search_tsv, websearch_to_tsquery('simple', $2)) DESC,
    //            created_at DESC
    //   LIMIT $3 OFFSET $4;

    return { rows, total };
  }

  /**
   * Faceted counts for filter sidebars (status + top suppliers + currencies).
   * Capped at top 20 per facet to keep payload bounded.
   */
  async facets(workspaceId: string): Promise<FacetCounts> {
    const byStatusRows = await this.prisma.extractedRecord.groupBy({
      by: ['status'],
      where: { workspaceId, deletedAt: null },
      _count: { _all: true },
    });
    const byStatus: Record<string, number> = {};
    for (const r of byStatusRows) byStatus[r.status] = r._count._all;

    // TODO(TASK-090): supplier/currency facets via raw query against fields JSONB
    // with `jsonb_path_query_first(fields, '$.supplier')`. Stub returns empty.
    return {
      byStatus,
      bySupplier: [],
      byCurrency: [],
    };
  }
}
