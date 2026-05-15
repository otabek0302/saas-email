import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { SyncController } from './handlers.js';
import { SyncRepository } from './repository.js';
import { RawEmailRepository } from './raw-email.repository.js';
import { AttachmentUploader } from './attachment.uploader.js';
import { SyncService } from './service.js';
import { BackfillProcessor, SYNC_BACKFILL_QUEUE } from './backfill.processor.js';
import { IncrementalProcessor, SYNC_INCREMENTAL_QUEUE } from './incremental.processor.js';
import { SyncGateway } from './sync.gateway.js';
import { SYNC_PORT, localSyncAdapter } from './adapters/local.js';
import { ConnectorModule } from '../connector/connector.module.js';

/**
 * S9 SYNC-SERVICE — NestJS module.
 *
 * Exports:
 *   - SyncService: bound directly (within-module use)
 *   - SYNC_PORT: bound via local adapter for sibling modules
 *     (S10 EXTRACTION-AI, S13 ADMIN) that depend on SyncPort.
 *
 * Queue wiring (TASK-070):
 *   - `sync.backfill`    — initial mailbox backfill on ACCOUNT_CONNECTED.
 *   - `sync.incremental` — periodic delta fetch (registered for parity;
 *                          the cron schedule is not wired yet — see
 *                          incremental.processor.ts).
 *
 * Worker concurrency stays at BullMQ defaults (1). Per the rate-limit
 * spec (Gmail 250 quota/sec/user, Graph 10k/10min/app) we throttle inside
 * the processor with a fixed inter-page sleep — not by parallelism.
 *
 * Imports ConnectorModule so the backfill worker can resolve
 * ConnectorService to refresh OAuth access tokens before each adapter
 * call.
 */
@Module({
  imports: [
    ConnectorModule,
    BullModule.registerQueue(
      { name: SYNC_BACKFILL_QUEUE },
      { name: SYNC_INCREMENTAL_QUEUE },
    ),
  ],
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
