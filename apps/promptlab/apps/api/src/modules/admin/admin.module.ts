import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/identity.module.js';
import { WorkspaceModule } from '../workspace/workspace.module.js';
import { ConnectorModule } from '../connector/connector.module.js';
import { SyncModule } from '../sync/sync.module.js';
import { PaymentModule } from '../payment/payment.module.js';
import { AuditModule } from '../audit/audit.module.js';
import { AdminController } from './handlers.js';
import { AdminService } from './service.js';
import { BillingOpsService } from './billing-ops.service.js';
import { ConnectorHealthService } from './connector-health.service.js';
import { LocalAdminAdapter } from './adapters/local.js';

/**
 * S13 ADMIN-SERVICE — module wiring.
 *
 * Consumer-only service: depends on IdentityPort, WorkspacePort,
 * ConnectorPort, SyncPort, PaymentPort, AuditPort. Each upstream module
 * exports its port symbol via its module's `exports`, so importing the
 * module here is what makes those tokens available for injection.
 *
 * The Stripe adapter is re-injected from PaymentModule (exported indirectly
 * through PaymentService) — admin's billing-ops uses it for the refund call.
 *
 * PrismaService is provided globally by DatabaseModule (imported at app
 * root), so it does not need to be listed here.
 */
@Module({
  imports: [
    IdentityModule,
    WorkspaceModule,
    ConnectorModule,
    SyncModule,
    PaymentModule,
    AuditModule,
  ],
  controllers: [AdminController],
  providers: [
    AdminService,
    BillingOpsService,
    ConnectorHealthService,
    LocalAdminAdapter,
  ],
  exports: [AdminService, BillingOpsService, ConnectorHealthService],
})
export class AdminModule {}
