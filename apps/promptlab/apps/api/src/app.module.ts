import { Module } from '@nestjs/common';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { HealthController } from './shared/health.controller.js';
import { DatabaseModule } from './database/database.module.js';
import { IdentityModule } from './modules/identity/identity.module.js';
import { NotificationModule } from './modules/notification/notification.module.js';
import { WorkspaceModule } from './modules/workspace/workspace.module.js';
import { PaymentModule } from './modules/payment/payment.module.js';
import { AuditModule } from './modules/audit/audit.module.js';
import { AnalyticsModule } from './modules/analytics/analytics.module.js';
import { ConnectorModule } from './modules/connector/connector.module.js';
import { SyncModule } from './modules/sync/sync.module.js';
import { ExtractionAiModule } from './modules/extraction-ai/extraction-ai.module.js';
import { DataModule } from './modules/data/data.module.js';
import { ExportModule } from './modules/export/export.module.js';
import { AdminModule } from './modules/admin/admin.module.js';

/**
 * Root application module.
 *
 * Module wiring happens here. Per the hybrid architecture contract:
 * - Each service module (S1-S13) lives under `src/modules/<svc>/`
 * - Modules import only from `@promptlab/ports` for cross-module access
 * - No cross-module imports of service.ts / repository.ts / internals
 *
 * Service modules will be added by their respective TASK-0XX tasks.
 */
@Module({
  imports: [
    EventEmitterModule.forRoot({ wildcard: false, delimiter: '.' }),
    DatabaseModule,
    IdentityModule,
    NotificationModule,
    WorkspaceModule,
    PaymentModule,
    AuditModule,
    AnalyticsModule,
    ConnectorModule,
    SyncModule,
    ExtractionAiModule,
    DataModule,
    ExportModule,
    AdminModule,
  ],
  controllers: [HealthController],
  providers: [],
})
export class AppModule {}
