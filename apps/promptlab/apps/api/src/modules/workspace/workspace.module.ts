import { Module } from '@nestjs/common';
import { WorkspaceService } from './service.js';
import { WorkspaceRepository } from './repository.js';
import { WorkspaceController } from './handlers.js';
import { InviteService } from './invite.service.js';
import { WorkspacePortImpl } from './port.js';
import { workspaceLocalProvider, WORKSPACE_PORT } from './adapters/local.js';

/**
 * S7 WORKSPACE-SERVICE NestJS module.
 *
 * Exports the port symbol so other modules (S6 PAYMENT, S8 CONNECTOR, …)
 * can inject the WorkspacePort interface without touching internals.
 */
@Module({
  controllers: [WorkspaceController],
  providers: [
    WorkspaceRepository,
    WorkspaceService,
    InviteService,
    WorkspacePortImpl,
    workspaceLocalProvider,
  ],
  exports: [WORKSPACE_PORT, WorkspaceService],
})
export class WorkspaceModule {}
