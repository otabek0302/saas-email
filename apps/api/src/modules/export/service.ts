import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { ExportPort, ExportSnapshot } from '@promptlab/ports/export.js';
import type { ExportFormat, Plan } from '@promptlab/types';
import type { Export } from '@prisma/client';
import { ExportRepository } from './repository.js';
import { CloudinaryUploader } from './cloudinary.uploader.js';
import {
  EXPORT_EVENTS,
  type ExportCreatedPayload,
  type ExportDownloadedPayload,
} from './events.js';

export interface CreateExportInput {
  workspaceId: string;
  createdByUserId: string;
  plan: Plan;
  format: ExportFormat;
  filterSnapshot: Record<string, unknown>;
}

/**
 * Whitelist of currently-supported export formats.
 *
 * Worker spec §4 (extended): CSV + XLSX + JSON + ZIP. JSON is machine-
 * readable for ERP/BI ingest; ZIP bundles the source rows + attachment
 * binaries (with `MISSING_BLOB.txt` placeholders until TASK-085 wires
 * blob storage).
 */
export const FORMAT_WHITELIST: readonly ExportFormat[] = [
  'csv',
  'xlsx',
  'json',
  'zip',
] as const;

/** Formats reserved for Pro+ (Free tier sees CSV only). */
const PAID_ONLY_FORMATS: readonly ExportFormat[] = ['xlsx', 'json', 'zip'] as const;

/**
 * S12 EXPORT-SERVICE — concrete ExportPort.
 *
 * Worker spec §4 contract:
 *   - Free tier: CSV only.
 *   - Trial / Pro / Enterprise / Custom: CSV, XLSX, JSON, ZIP.
 *   - Signed URL TTL = 24h. Per-download audit emitted.
 *   - Queue dispatch happens here; ExportProcessor consumes the job.
 */
@Injectable()
export class ExportService implements ExportPort {
  private readonly logger = new Logger(ExportService.name);

  constructor(
    private readonly repo: ExportRepository,
    private readonly uploader: CloudinaryUploader,
    private readonly events: EventEmitter2,
  ) {}

  // ─── ExportPort surface ──────────────────────────────────────────

  async create(input: Omit<CreateExportInput, 'plan'>): Promise<{ exportId: string }> {
    // ExportPort lacks `plan` — we treat the workspace plan as Pro for
    // the bare ExportPort.create() path (e.g. system-initiated exports
    // via S13 admin tools). The handler in handlers.ts goes through
    // `createWithPlanGate` to enforce CSV-only on Free.
    const row = await this.persistCreate({
      workspaceId: input.workspaceId,
      createdByUserId: input.createdByUserId,
      format: input.format,
      filterSnapshot: input.filterSnapshot,
    });
    return { exportId: row.id };
  }

  async get(id: string): Promise<ExportSnapshot | null> {
    const row = await this.repo.findById(id);
    return row ? this.toPortSnapshot(row) : null;
  }

  // ─── Plan gate + queue dispatch (handlers consume this) ──────────

  async createWithPlanGate(input: CreateExportInput): Promise<{ exportId: string }> {
    if (!FORMAT_WHITELIST.includes(input.format)) {
      throw new BadRequestException({
        code: 'UNSUPPORTED_FORMAT',
        message: `Format '${input.format}' is not supported for export.`,
      });
    }
    // Free tier is CSV-only. Trialing accounts (3-day Pro trial) get every
    // format unlocked so they can evaluate the full export surface. Pro+
    // is unrestricted.
    if (input.plan === 'free' && PAID_ONLY_FORMATS.includes(input.format)) {
      throw new ForbiddenException({
        code: 'FORMAT_REQUIRES_UPGRADE',
        message: `${input.format.toUpperCase()} export requires Pro or higher. CSV is available on Free.`,
      });
    }

    const row = await this.persistCreate(input);

    // External dependency: BullMQ queue.add('exports', { exportId }) — wired by
    // compose-root via @nestjs/bullmq. Service stays in-process here so unit
    // tests don't need a Redis instance.
    this.logger.log(`export ${row.id} queued (format=${row.format}, ws=${row.workspaceId})`);

    return { exportId: row.id };
  }

  async listForWorkspace(workspaceId: string): Promise<ExportSnapshot[]> {
    const rows = await this.repo.listByWorkspace(workspaceId);
    return rows.map((r) => this.toPortSnapshot(r));
  }

  async cancel(id: string): Promise<{ cancelled: boolean }> {
    const result = await this.repo.cancelIfQueued(id);
    if (result.count === 0) {
      throw new BadRequestException({
        code: 'EXPORT_NOT_CANCELLABLE',
        message: 'Export is already terminal or does not exist',
      });
    }
    return { cancelled: true };
  }

  /**
   * Returns a download URL and emits the per-download audit event.
   * Throws if expired (24h TTL passed) or if the file was nullified by
   * the expiry sweeper.
   */
  async download(input: {
    exportId: string;
    actorUserId: string;
  }): Promise<{ url: string; expiresAt: Date }> {
    const row = await this.repo.findById(input.exportId);
    if (!row) {
      throw new NotFoundException({ code: 'EXPORT_NOT_FOUND', message: 'Export not found' });
    }
    if (row.status !== 'ready' || !row.fileUrl || !row.expiresAt) {
      throw new BadRequestException({
        code: 'EXPORT_NOT_READY',
        message: `Export is in status '${row.status}'`,
      });
    }
    if (row.expiresAt.getTime() < Date.now()) {
      throw new BadRequestException({ code: 'EXPORT_EXPIRED', message: 'Signed URL expired' });
    }

    const url = await this.uploader.sign(row.workspaceId, row.fileUrl);

    const payload: ExportDownloadedPayload = {
      exportId: row.id,
      workspaceId: row.workspaceId,
      downloadedByUserId: input.actorUserId,
      downloadedAt: new Date().toISOString(),
    };
    this.events.emit(EXPORT_EVENTS.DOWNLOADED, payload);

    return { url, expiresAt: row.expiresAt };
  }

  // ─── helpers ─────────────────────────────────────────────────────

  private async persistCreate(input: {
    workspaceId: string;
    createdByUserId: string;
    format: ExportFormat;
    filterSnapshot: Record<string, unknown>;
  }): Promise<Export> {
    const row = await this.repo.create({
      workspaceId: input.workspaceId,
      createdByUserId: input.createdByUserId,
      format: input.format,
      filterSnapshot: input.filterSnapshot as never,
      status: 'queued',
    });

    const payload: ExportCreatedPayload = {
      exportId: row.id,
      workspaceId: row.workspaceId,
      createdByUserId: row.createdByUserId,
      format: row.format as ExportFormat,
      filterSnapshot: input.filterSnapshot,
    };
    this.events.emit(EXPORT_EVENTS.CREATED, payload);
    return row;
  }

  private toPortSnapshot(row: Export): ExportSnapshot {
    return {
      id: row.id,
      workspaceId: row.workspaceId,
      format: row.format as ExportFormat,
      status: row.status,
      recordCount: row.recordCount,
      fileUrl: row.fileUrl,
      expiresAt: row.expiresAt,
    };
  }
}
