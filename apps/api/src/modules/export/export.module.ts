import { Module } from '@nestjs/common';
import { ExportController } from './handlers.js';
import { ExportRepository } from './repository.js';
import { ExportService } from './service.js';
import { CsvWriter } from './writers/csv.writer.js';
import { XlsxWriter } from './writers/xlsx.writer.js';
import { JsonWriter } from './writers/json.writer.js';
import { ZipWriter } from './writers/zip.writer.js';
import { CloudinaryUploader } from './cloudinary.uploader.js';
import { ExportProcessor } from './export.processor.js';
import { ExpiryCron } from './expiry.cron.js';
import { EXPORT_PORT, localExportAdapter } from './adapters/local.js';
import { DataModule } from '../data/data.module.js';
import { PaymentModule } from '../payment/payment.module.js';
import { WorkspaceModule } from '../workspace/workspace.module.js';

/**
 * S12 EXPORT-SERVICE — NestJS module.
 *
 * Imports DataModule so the ExportProcessor can inject DATA_PORT.
 * (The processor needs to stream rows via DataPort.streamForExport.)
 *
 * Exports:
 *   - ExportService: bound directly (within-module use)
 *   - EXPORT_PORT: bound via local adapter for S13 admin metrics
 *
 * Stubs:
 *   - XlsxWriter currently re-streams CSV (TASK-100 wires ExcelJS).
 *   - CloudinaryUploader returns a fake signed URL.
 *   - ExportProcessor + ExpiryCron defined but not wired to BullMQ /
 *     @nestjs/schedule yet (TASK-100, TASK-102).
 */
@Module({
  imports: [DataModule, PaymentModule, WorkspaceModule],
  controllers: [ExportController],
  providers: [
    ExportRepository,
    CsvWriter,
    XlsxWriter,
    JsonWriter,
    ZipWriter,
    CloudinaryUploader,
    ExportProcessor,
    ExpiryCron,
    ExportService,
    {
      provide: EXPORT_PORT,
      useFactory: (svc: ExportService) => localExportAdapter(svc),
      inject: [ExportService],
    },
  ],
  exports: [ExportService, EXPORT_PORT],
})
export class ExportModule {}
