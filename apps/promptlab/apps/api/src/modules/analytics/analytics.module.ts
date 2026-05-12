import { Module } from '@nestjs/common';
import { AnalyticsController } from './handlers.js';
import { AnalyticsEventSinks } from './sinks.js';
import { AnalyticsPortImpl, ANALYTICS_PORT } from './port.js';
import { AnalyticsRefreshCron } from './refresh.cron.js';
import { AnalyticsRepository } from './repository.js';
import { AnalyticsService } from './service.js';
import { LocalAnalyticsAdapter } from './adapters/local.js';

/**
 * S5 ANALYTICS-SERVICE — module wiring.
 *
 * Subscribes to ANALYTICS_SINK_EVENTS via the global EventEmitter2
 * (EventEmitterModule.forRoot in app.module.ts). Materialized views
 * are refreshed every 15 minutes by AnalyticsRefreshCron.
 *
 * Exports ANALYTICS_PORT so S13 admin can read aggregates without
 * touching analytics internals.
 *
 * PrismaService is provided globally by DatabaseModule.
 */
@Module({
  controllers: [AnalyticsController],
  providers: [
    AnalyticsRepository,
    AnalyticsService,
    AnalyticsEventSinks,
    AnalyticsRefreshCron,
    AnalyticsPortImpl,
    LocalAnalyticsAdapter,
    { provide: ANALYTICS_PORT, useExisting: AnalyticsPortImpl },
  ],
  exports: [ANALYTICS_PORT, AnalyticsService],
})
export class AnalyticsModule {}
