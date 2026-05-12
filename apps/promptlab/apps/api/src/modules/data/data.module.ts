import { Module } from '@nestjs/common';
import { InboxExtractedController } from './handlers.js';
import { DataRepository } from './repository.js';
import { DataService } from './service.js';
import { StatusService } from './status.service.js';
import { SearchService } from './search.service.js';
import { FieldEditService } from './field-edit.service.js';
import { SidePanelService } from './side-panel.service.js';
import { BulkService } from './bulk.service.js';
import { DATA_PORT, localDataAdapter } from './adapters/local.js';

/**
 * S11 DATA-SERVICE — NestJS module.
 *
 * Exports:
 *   - DataService: bound directly (within-module use)
 *   - DATA_PORT: bound via local adapter for sibling modules
 *     (S10 writes records, S12 streams for export, S13 reads counts).
 */
@Module({
  controllers: [InboxExtractedController],
  providers: [
    DataRepository,
    StatusService,
    SearchService,
    FieldEditService,
    SidePanelService,
    BulkService,
    DataService,
    {
      provide: DATA_PORT,
      useFactory: (svc: DataService) => localDataAdapter(svc),
      inject: [DataService],
    },
  ],
  exports: [DataService, DATA_PORT],
})
export class DataModule {}
