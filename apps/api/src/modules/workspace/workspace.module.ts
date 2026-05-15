import { Module } from '@nestjs/common';
import { WorkspaceService } from './service.js';
import { WorkspaceRepository } from './repository.js';
import { WorkspaceController } from './handlers.js';
import { WorkspacePortImpl } from './port.js';
import { workspaceLocalProvider, WORKSPACE_PORT } from './adapters/local.js';
import { PaymentModule } from '../payment/payment.module.js';

/**
 * S7 WORKSPACE-SERVICE NestJS module.
 *
 * Imports PaymentModule for the PAYMENT_PORT — needed to resolve the
 * user's plan when enforcing the per-plan workspace quota.
 *
 * Single-user model: every user owns 1+ workspaces, no team invites,
 * no member management. Quota enforced per plan in WorkspaceService.
 */
@Module({
  imports: [PaymentModule],
  controllers: [WorkspaceController],
  providers: [
    WorkspaceRepository,
    WorkspaceService,
    WorkspacePortImpl,
    workspaceLocalProvider,
  ],
  exports: [WORKSPACE_PORT, WorkspaceService],
})
export class WorkspaceModule {}
