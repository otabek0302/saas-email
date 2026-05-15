import { Module, Logger } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { BullModule } from '@nestjs/bullmq';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { HealthController } from './shared/health.controller.js';
import { DatabaseModule } from './database/database.module.js';
import { IdentityModule } from './modules/identity/identity.module.js';
import { NotificationModule } from './modules/notification/notification.module.js';
import { WorkspaceModule } from './modules/workspace/workspace.module.js';
import { PaymentModule } from './modules/payment/payment.module.js';
import { ConnectorModule } from './modules/connector/connector.module.js';
import { SyncModule } from './modules/sync/sync.module.js';
import { ExtractionAiModule } from './modules/extraction-ai/extraction-ai.module.js';
import { DataModule } from './modules/data/data.module.js';
import { ExportModule } from './modules/export/export.module.js';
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
    // Per-route throttling — handlers opt-in via @Throttle({ name: ... })
    // decorators. The global default applies to any unmarked route to
    // catch foot-guns (e.g. a forgotten decorator on a new auth endpoint).
    // Each named bucket is enforced by `ThrottlerGuard` registered as
    // APP_GUARD below.
    ThrottlerModule.forRoot([
      // Global safety net — generous enough for normal browsing.
      { name: 'default', ttl: 60_000, limit: 120 },
      // /api/auth/signup — 5 per 15 min per IP
      { name: 'auth-signup', ttl: 15 * 60_000, limit: 5 },
      // /api/auth/signin — 10 per 5 min per IP
      { name: 'auth-signin', ttl: 5 * 60_000, limit: 10 },
      // /api/auth/password/forgot — 3 per 15 min per IP
      { name: 'auth-forgot', ttl: 15 * 60_000, limit: 3 },
      // /api/auth/password/reset — 5 per 15 min per IP
      { name: 'auth-reset', ttl: 15 * 60_000, limit: 5 },
      // OAuth callback — 20 per 5 min per IP (chatty during dev)
      { name: 'auth-oauth-callback', ttl: 5 * 60_000, limit: 20 },
      // /api/accounts/{gmail,microsoft365,imap}/connect — 10 per 5 min
      { name: 'connect', ttl: 5 * 60_000, limit: 10 },
    ]),
    DatabaseModule,
    IdentityModule,
    NotificationModule,
    WorkspaceModule,
    PaymentModule,
    ConnectorModule,
    SyncModule,
    ExtractionAiModule,
    DataModule,
    ExportModule,
    DashboardModule,
  ],
  controllers: [HealthController],
  providers: [
    // Apply ThrottlerGuard globally so unmarked routes still get the
    // default bucket. Per-route limits override via @Throttle({...}).
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}
