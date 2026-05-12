import { Inject, Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { DataPort } from '@promptlab/ports/data.js';
import type { ExportFormat } from '@promptlab/types';
import { ExportRepository } from './repository.js';
import { CsvWriter } from './writers/csv.writer.js';
import { XlsxWriter } from './writers/xlsx.writer.js';
import { CloudinaryUploader } from './cloudinary.uploader.js';
import { EXPORT_EVENTS, type ExportReadyPayload } from './events.js';
import { DATA_PORT } from '../data/adapters/local.js';

export interface ExportJob {
  exportId: string;
}

/**
 * S12 EXPORT-SERVICE — BullMQ worker stub.
 *
 * Wired by compose-root via @nestjs/bullmq. We define the processor only;
 * the actual `@Processor('exports')` decorator + `BullModule.registerQueue`
 * happen in TASK-100.
 *
 * Flow:
 *   1. Load export row, mark running
 *   2. Open stream from DataPort.streamForExport(filterSnapshot)
 *   3. Pipe through writer (CSV or XLSX)
 *   4. Upload to Cloudinary (24h signed URL)
 *   5. Mark ready with fileUrl + expiresAt, emit EXPORT_READY
 *
 * Failure handling: any exception → status=failed, retain filterSnapshot
 * so user can retry from history.
 */
@Injectable()
export class ExportProcessor {
  private readonly logger = new Logger(ExportProcessor.name);

  constructor(
    private readonly repo: ExportRepository,
    private readonly csv: CsvWriter,
    private readonly xlsx: XlsxWriter,
    private readonly uploader: CloudinaryUploader,
    private readonly events: EventEmitter2,
    @Inject(DATA_PORT) private readonly data: DataPort,
  ) {}

  async process(job: ExportJob): Promise<void> {
    const exp = await this.repo.findById(job.exportId);
    if (!exp) {
      this.logger.warn(`export ${job.exportId} disappeared before processing`);
      return;
    }
    await this.repo.update(exp.id, { status: 'running' });

    try {
      const filter = exp.filterSnapshot as Record<string, unknown>;
      const filterArg: import('@promptlab/ports/data.js').DataPortFilter = {
        workspaceId: exp.workspaceId,
      };
      if (typeof filter.status === 'string') {
        filterArg.status = filter.status as import('@promptlab/types').RecordStatus;
      }
      if (typeof filter.supplier === 'string') {
        filterArg.supplier = filter.supplier;
      }
      if (filter.dateFrom) {
        filterArg.dateFrom = new Date(filter.dateFrom as string);
      }
      if (filter.dateTo) {
        filterArg.dateTo = new Date(filter.dateTo as string);
      }
      if (typeof filter.fullText === 'string') {
        filterArg.fullText = filter.fullText;
      }
      const source = this.data.streamForExport(filterArg);

      // Count rows while streaming via a wrapper iterator.
      let recordCount = 0;
      const counted = (async function* () {
        for await (const r of source) {
          recordCount++;
          yield r;
        }
      })();

      const writer = exp.format === 'xlsx' ? this.xlsx : this.csv;
      const stream = writer.stream(counted);
      const contentType =
        exp.format === 'xlsx'
          ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
          : 'text/csv';
      const filename = `promptlab-export-${exp.id}.${exp.format === 'xlsx' ? 'xlsx' : 'csv'}`;

      const upload = await this.uploader.upload({
        workspaceId: exp.workspaceId,
        stream,
        contentType,
        filename,
      });

      await this.repo.update(exp.id, {
        status: 'ready',
        recordCount,
        fileUrl: upload.url,
        fileSizeBytes: BigInt(upload.sizeBytes),
        expiresAt: upload.expiresAt,
      });

      const payload: ExportReadyPayload = {
        exportId: exp.id,
        workspaceId: exp.workspaceId,
        format: exp.format as ExportFormat,
        recordCount,
        fileUrl: upload.url,
        fileSizeBytes: upload.sizeBytes,
        expiresAt: upload.expiresAt.toISOString(),
      };
      this.events.emit(EXPORT_EVENTS.READY, payload);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      await this.repo.update(exp.id, { status: 'failed' });
      this.logger.error(`export ${exp.id} failed: ${message}`);
      throw err;
    }
  }
}
