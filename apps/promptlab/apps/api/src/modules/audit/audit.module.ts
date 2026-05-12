import { Module } from '@nestjs/common';
import { AuditController } from './handlers.js';
import { AuditEventSinks } from './sinks.js';
import { AuditPortImpl, AUDIT_PORT } from './port.js';
import { AuditRepository } from './repository.js';
import { AuditRetentionCron } from './retention.cron.js';
import { AuditService } from './service.js';
import { LocalAuditAdapter } from './adapters/local.js';
import { PortabilityService } from './portability.service.js';

/**
 * S4 AUDIT-SERVICE — module wiring.
 *
 * Universal sink: AuditEventSinks subscribes to every name in
 * AUDIT_SINK_EVENTS via the global @nestjs/event-emitter bus
 * (EventEmitter2 provided by EventEmitterModule.forRoot in
 * app.module.ts).
 *
 * Exports the canonical AuditPort token so other modules consume the
 * write path via DI without importing the concrete service.
 *
 * PrismaService is provided globally by DatabaseModule.
 */
@Module({
  controllers: [AuditController],
  providers: [
    AuditRepository,
    AuditService,
    AuditEventSinks,
    AuditRetentionCron,
    PortabilityService,
    AuditPortImpl,
    LocalAuditAdapter,
    { provide: AUDIT_PORT, useExisting: AuditPortImpl },
  ],
  exports: [AUDIT_PORT, AuditService],
})
export class AuditModule {}
