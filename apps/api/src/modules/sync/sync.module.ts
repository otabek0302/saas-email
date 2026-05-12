import { Module } from '@nestjs/common';
import { SyncController } from './handlers.js';
import { SyncRepository } from './repository.js';
import { RawEmailRepository } from './raw-email.repository.js';
import { AttachmentUploader } from './attachment.uploader.js';
import { SyncService } from './service.js';
import { BackfillProcessor } from './backfill.processor.js';
import { IncrementalProcessor } from './incremental.processor.js';
import { SyncGateway } from './sync.gateway.js';
import { SYNC_PORT, localSyncAdapter } from './adapters/local.js';

/**
 * S9 SYNC-SERVICE — NestJS module.
 *
 * Exports:
 *   - SyncService: bound directly (within-module use)
 *   - SYNC_PORT: bound via local adapter for sibling modules
 *     (S10 EXTRACTION-AI, S13 ADMIN) that depend on SyncPort.
 *
 * TODO(TASK-070): register BackfillProcessor + IncrementalProcessor as
 * BullMQ Workers via @nestjs/bullmq once the queue infra lands.
 *
 * TODO(TASK-072): wire SyncGateway as @WebSocketGateway with
 * @fastify/websocket adapter.
 */
@Module({
  controllers: [SyncController],
  providers: [
    SyncRepository,
    RawEmailRepository,
    AttachmentUploader,
    SyncService,
    BackfillProcessor,
    IncrementalProcessor,
    SyncGateway,
    {
      provide: SYNC_PORT,
      useFactory: (svc: SyncService) => localSyncAdapter(svc),
      inject: [SyncService],
    },
  ],
  exports: [SyncService, SYNC_PORT, SyncGateway],
})
export class SyncModule {}
