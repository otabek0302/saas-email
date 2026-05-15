import { Module, Logger } from '@nestjs/common';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { BullModule } from '@nestjs/bullmq';
import { HealthController } from './shared/health.controller.js';
import { DatabaseModule } from './database/database.module.js';
import { IdentityModule } from './modules/identity/identity.module.js';
import { NotificationModule } from './modules/notification/notification.module.js';
import { WorkspaceModule } from './modules/workspace/workspace.module.js';
import { PaymentModule } from './modules/payment/payment.module.js';
import { AuditModule } from './modules/audit/audit.module.js';
import { ConnectorModule } from './modules/connector/connector.module.js';
import { SyncModule } from './modules/sync/sync.module.js';
import { ExtractionAiModule } from './modules/extraction-ai/extraction-ai.module.js';
import { DataModule } from './modules/data/data.module.js';
import { ExportModule } from './modules/export/export.module.js';
import { AdminModule } from './modules/admin/admin.module.js';
import { DashboardModule } from './modules/dashboard/dashboard.module.js';

/**
 * Root application module.
 *
 * Module wiring happens here. Per the hybrid architecture contract:
 * - Each service module (S1-S13) lives under `src/modules/<svc>/`
 * - Modules import only from `@promptlab/ports` for cross-module access
 * - No cross-module imports of service.ts / repository.ts / internals
 */
/**
 * Parse REDIS_URL into BullMQ connection options.
 *
 * Accepts:
 *   - redis://[:password@]host:port[/db]
 *   - rediss://...   (TLS)
 *
 * Falls back to localhost:6379 if env is missing or invalid (dev / unit-test
 * safety net — BullMQ tolerates unreachable Redis at module init).
 */
function bullConnectionFromEnv(): {
  host: string;
  port: number;
  password?: string;
  db?: number;
  tls?: Record<string, never>;
} {
  const raw = process.env['REDIS_URL'] ?? 'redis://localhost:6379';
  try {
    const u = new URL(raw);
    const host = u.hostname || 'localhost';
    const port = u.port ? Number(u.port) : 6379;
    const password = u.password ? decodeURIComponent(u.password) : undefined;
    const db = u.pathname && u.pathname.length > 1 ? Number(u.pathname.slice(1)) : undefined;
    const tls = u.protocol === 'rediss:' ? {} : undefined;
    return {
      host,
      port,
      ...(password ? { password } : {}),
      ...(db !== undefined && !Number.isNaN(db) ? { db } : {}),
      ...(tls ? { tls } : {}),
    };
  } catch (err) {
    new Logger('AppModule').warn(`Invalid REDIS_URL=${raw}: ${(err as Error).message}; defaulting to localhost`);
    return { host: 'localhost', port: 6379 };
  }
}

@Module({
  imports: [
    EventEmitterModule.forRoot({ wildcard: false, delimiter: '.' }),
    BullModule.forRoot({
      connection: bullConnectionFromEnv(),
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: { count: 1000, age: 24 * 3600 },
        removeOnFail: { count: 5000 },
      },
    }),
    DatabaseModule,
    IdentityModule,
    NotificationModule,
    WorkspaceModule,
    PaymentModule,
    AuditModule,
    ConnectorModule,
    SyncModule,
    ExtractionAiModule,
    DataModule,
    ExportModule,
    AdminModule,
    DashboardModule,
  ],
  controllers: [HealthController],
  providers: [],
})
export class AppModule {}
