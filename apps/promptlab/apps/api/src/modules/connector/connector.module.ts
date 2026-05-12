import { Module } from '@nestjs/common';
import { AccountsController } from './handlers.js';
import { ConnectorRepository } from './repository.js';
import { ConnectorService } from './service.js';
import { GmailAdapter } from './adapters/gmail.adapter.js';
import { MicrosoftGraphAdapter } from './adapters/microsoft-graph.adapter.js';
import { ImapAdapter } from './adapters/imap.adapter.js';
import { KmsAdapter } from './kms.adapter.js';
import { CONNECTOR_PORT, localConnectorAdapter } from './adapters/local.js';

/**
 * S8 CONNECTOR-SERVICE — NestJS module.
 *
 * Exports:
 *   - ConnectorService: bound directly (within-module use)
 *   - CONNECTOR_PORT: bound via local adapter for sibling modules
 *     (S9 SYNC, S11 DATA, S13 ADMIN) that depend on the ConnectorPort.
 */
@Module({
  controllers: [AccountsController],
  providers: [
    ConnectorRepository,
    GmailAdapter,
    MicrosoftGraphAdapter,
    ImapAdapter,
    KmsAdapter,
    ConnectorService,
    {
      provide: CONNECTOR_PORT,
      useFactory: (svc: ConnectorService) => localConnectorAdapter(svc),
      inject: [ConnectorService],
    },
  ],
  exports: [ConnectorService, ConnectorRepository, CONNECTOR_PORT],
})
export class ConnectorModule {}
