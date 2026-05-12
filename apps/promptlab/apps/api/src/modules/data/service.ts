import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type {
  DataPort,
  DataPortFilter,
  ExtractedRecordRef,
} from '@promptlab/ports/data.js';
import type { ExtractedFields, RecordStatus } from '@promptlab/types';
import type { ExtractedRecord } from '@prisma/client';
import { DataRepository } from './repository.js';
import { StatusService } from './status.service.js';
import { SearchService } from './search.service.js';
import { FieldEditService } from './field-edit.service.js';
import { SidePanelService } from './side-panel.service.js';
import { BulkService, type BulkAction, type BulkResult } from './bulk.service.js';
import {
  DATA_EVENTS,
  type RecordCreatedPayload,
  type RecordNeedsReviewPayload,
} from './events.js';

export interface ListInput {
  workspaceId: string;
  status?: RecordStatus;
  page: number;
  limit: number;
  /** Member role sees confirmed only — enforced upstream. */
  restrictToConfirmed?: boolean;
}

export interface ListResult {
  rows: ExtractedRecordRef[];
  total: number;
  page: number;
  limit: number;
}

/**
 * S11 DATA-SERVICE — façade that fulfils DataPort + orchestrates the
 * sub-services (status, search, field-edit, bulk, side-panel).
 *
 * Auto-confirm rule (worker §4): if every per-field confidence ≥ workspace
 * threshold (default 0.90) → confirmed; else → needs-review and emit
 * `extraction.record.needs_review` so the WS layer can push to reviewers.
 */
@Injectable()
export class DataService implements DataPort {
  private readonly logger = new Logger(DataService.name);

  constructor(
    private readonly repo: DataRepository,
    private readonly status: StatusService,
    private readonly search: SearchService,
    private readonly fieldEdit: FieldEditService,
    private readonly sidePanel: SidePanelService,
    private readonly bulk: BulkService,
    private readonly events: EventEmitter2,
  ) {}

  // ─── DataPort surface ────────────────────────────────────────────

  async writeExtractedRecord(input: {
    workspaceId: string;
    rawEmailId: string;
    extractionRunId: string;
    fields: ExtractedFields;
    confidence: Record<string, number>;
    autoConfirmThreshold: number;
  }): Promise<{ id: string; status: RecordStatus }> {
    const initialStatus = this.status.computeInitialStatus({
      confidence: input.confidence,
      threshold: input.autoConfirmThreshold,
    });

    const row = await this.repo.create({
      workspaceId: input.workspaceId,
      rawEmailId: input.rawEmailId,
      extractionRunId: input.extractionRunId,
      status: this.status.toPrisma(initialStatus),
      fields: input.fields as never,
      confidence: input.confidence as never,
      ...(initialStatus === 'confirmed' ? { confirmedAt: new Date() } : {}),
    });

    const createdPayload: RecordCreatedPayload = {
      recordId: row.id,
      workspaceId: row.workspaceId,
      rawEmailId: row.rawEmailId,
      extractionRunId: row.extractionRunId,
      status: initialStatus,
      fields: input.fields,
      confidence: input.confidence,
      createdAt: row.createdAt.toISOString(),
    };
    this.events.emit(DATA_EVENTS.CREATED, createdPayload);

    if (initialStatus === 'needs-review') {
      const needsReviewPayload: RecordNeedsReviewPayload = {
        recordId: row.id,
        workspaceId: row.workspaceId,
        overallConfidence: this.status.overallConfidence(input.confidence),
        threshold: input.autoConfirmThreshold,
      };
      this.events.emit(DATA_EVENTS.NEEDS_REVIEW, needsReviewPayload);
    }

    return { id: row.id, status: initialStatus };
  }

  async getRecord(id: string): Promise<ExtractedRecordRef | null> {
    const row = await this.repo.findById(id);
    return row ? this.toPortRef(row) : null;
  }

  async *streamForExport(filter: DataPortFilter): AsyncIterable<ExtractedRecordRef> {
    const status = filter.status ? this.status.toPrisma(filter.status) : undefined;
    for await (const row of this.repo.stream({
      workspaceId: filter.workspaceId,
      ...(status !== undefined ? { status } : {}),
      ...(filter.supplier !== undefined ? { supplier: filter.supplier } : {}),
      ...(filter.dateFrom !== undefined ? { dateFrom: filter.dateFrom } : {}),
      ...(filter.dateTo !== undefined ? { dateTo: filter.dateTo } : {}),
    })) {
      yield this.toPortRef(row);
    }
  }

  async countByStatus(workspaceId: string): Promise<Record<RecordStatus, number>> {
    const groups = await this.repo.countByStatus(workspaceId);
    const result: Record<RecordStatus, number> = {
      'needs-review': 0,
      confirmed: 0,
      rejected: 0,
    };
    for (const g of groups) {
      result[this.status.fromPrisma(g.status)] = g._count._all;
    }
    return result;
  }

  // ─── Internal API (used by handlers) ─────────────────────────────

  async list(input: ListInput): Promise<ListResult> {
    const status = input.restrictToConfirmed
      ? this.status.toPrisma('confirmed')
      : input.status
        ? this.status.toPrisma(input.status)
        : undefined;
    const offset = (input.page - 1) * input.limit;
    const statusPart = status !== undefined ? { status } : {};
    const [rows, total] = await Promise.all([
      this.repo.listByWorkspace({ workspaceId: input.workspaceId, ...statusPart, limit: input.limit, offset }),
      this.repo.countByWorkspace({ workspaceId: input.workspaceId, ...statusPart }),
    ]);
    return {
      rows: rows.map((r) => this.toPortRef(r)),
      total,
      page: input.page,
      limit: input.limit,
    };
  }

  async confirm(recordId: string, actorUserId: string): Promise<ExtractedRecordRef> {
    return this.transition(recordId, 'confirmed', actorUserId);
  }

  async reject(recordId: string, actorUserId: string): Promise<ExtractedRecordRef> {
    return this.transition(recordId, 'rejected', actorUserId);
  }

  async editFields(input: {
    recordId: string;
    actorUserId: string;
    patch: Partial<Record<keyof ExtractedFields, unknown>>;
  }): Promise<ExtractedFields> {
    return this.fieldEdit.edit(input);
  }

  async getSidePanel(recordId: string) {
    return this.sidePanel.getForRecord(recordId);
  }

  async searchRecords(input: {
    workspaceId: string;
    query: string;
    status?: RecordStatus;
    page: number;
    limit: number;
  }) {
    const status = input.status ? this.status.toPrisma(input.status) : undefined;
    const offset = (input.page - 1) * input.limit;
    const { rows, total } = await this.search.search({
      workspaceId: input.workspaceId,
      query: input.query,
      ...(status !== undefined ? { status } : {}),
      limit: input.limit,
      offset,
    });
    const facets = await this.search.facets(input.workspaceId);
    return {
      rows: rows.map((r) => this.toPortRef(r)),
      total,
      page: input.page,
      limit: input.limit,
      facets,
    };
  }

  async bulkAction(input: {
    workspaceId: string;
    actorUserId: string;
    recordIds: string[];
    action: BulkAction;
  }): Promise<BulkResult> {
    return this.bulk.execute(input);
  }

  // ─── helpers ─────────────────────────────────────────────────────

  private async transition(
    recordId: string,
    to: RecordStatus,
    actorUserId: string,
  ): Promise<ExtractedRecordRef> {
    const row = await this.repo.findById(recordId);
    if (!row) {
      throw new NotFoundException({ code: 'RECORD_NOT_FOUND', message: 'Record not found' });
    }
    const from = this.status.fromPrisma(row.status);
    this.status.assertTransitionAllowed(from, to);

    const updated = await this.repo.update(recordId, {
      status: this.status.toPrisma(to),
      ...(to === 'confirmed'
        ? { confirmedByUserId: actorUserId, confirmedAt: new Date(), rejectedAt: null }
        : { rejectedAt: new Date() }),
    });

    this.events.emit(
      to === 'confirmed' ? DATA_EVENTS.CONFIRMED : DATA_EVENTS.REJECTED,
      to === 'confirmed'
        ? { recordId, workspaceId: row.workspaceId, confirmedByUserId: actorUserId, confirmedAt: new Date().toISOString() }
        : { recordId, workspaceId: row.workspaceId, rejectedByUserId: actorUserId, rejectedAt: new Date().toISOString() },
    );

    return this.toPortRef(updated);
  }

  private toPortRef(row: ExtractedRecord): ExtractedRecordRef {
    return {
      id: row.id,
      workspaceId: row.workspaceId,
      rawEmailId: row.rawEmailId,
      extractionRunId: row.extractionRunId,
      status: this.status.fromPrisma(row.status),
      fields: row.fields as unknown as ExtractedFields,
      confidence: row.confidence as unknown as Record<string, number>,
      createdAt: row.createdAt,
    };
  }
}
