import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Queue, QueueEvents, Worker, type ConnectionOptions, type Job } from 'bullmq';
import { AnalyticsRepository } from './repository.js';
import { REFRESH_INTERVAL_MINUTES } from './events.js';

/**
 * S5 ANALYTICS-SERVICE — TASK-112 materialized view refresh cron.
 *
 * Refreshes every materialized view CONCURRENTLY every 15 minutes via
 * a BullMQ repeatable job (cron `*\/15 * * * *`). CONCURRENTLY requires
 * a unique index on each MV — created in 00005_analytics_materialized_views.
 *
 * Locking strategy:
 *   - Redis is the distributed lock. BullMQ ensures only one Worker
 *     instance picks up each scheduled job, so multiple API replicas
 *     never run REFRESH simultaneously.
 *   - Per-view failures do not abort siblings — see repo.refreshAll().
 *
 * Events emitted on the local EventEmitter2 bus:
 *   - `analytics.refresh.completed`        { at, results }
 *   - `analytics.refresh.partial-failure`  { at, failures }
 *
 * Test/CI safety: if `REDIS_URL` is not set, the cron logs a warning
 * and the worker is not started. `runOnce()` remains callable so
 * integration tests can drive the refresh directly.
 */

const QUEUE_NAME = 'analytics-refresh';
const JOB_NAME = 'refresh-materialized-views';
const REPEAT_KEY = 'analytics-refresh-every-15m';
const CRON_PATTERN = `*/${REFRESH_INTERVAL_MINUTES} * * * *`;

export const ANALYTICS_REFRESH_EVENTS = {
  COMPLETED: 'analytics.refresh.completed',
  PARTIAL_FAILURE: 'analytics.refresh.partial-failure',
} as const;

export type RefreshResult = { view: string; ok: boolean; error?: string };

@Injectable()
export class AnalyticsRefreshCron implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AnalyticsRefreshCron.name);

  private queue: Queue | null = null;
  private worker: Worker | null = null;
  private queueEvents: QueueEvents | null = null;

  constructor(
    private readonly repo: AnalyticsRepository,
    private readonly bus: EventEmitter2,
  ) {}

  async onModuleInit(): Promise<void> {
    const redisUrl = process.env.REDIS_URL;
    if (!redisUrl) {
      this.logger.warn(
        `AnalyticsRefreshCron skipped — REDIS_URL not set (would run every ${REFRESH_INTERVAL_MINUTES} min)`,
      );
      return;
    }

    const connection: ConnectionOptions = { url: redisUrl };

    try {
      this.queue = new Queue(QUEUE_NAME, { connection });
      this.worker = new Worker(
        QUEUE_NAME,
        async () => {
          return this.runOnce();
        },
        { connection },
      );

      this.worker.on('failed', (job: Job | undefined, err: Error) => {
        this.logger.error(
          `Refresh job ${job?.id ?? '<unknown>'} failed: ${err.message}`,
        );
      });

      this.queueEvents = new QueueEvents(QUEUE_NAME, { connection });

      await this.queue.add(
        JOB_NAME,
        {},
        {
          repeat: { pattern: CRON_PATTERN, key: REPEAT_KEY },
          removeOnComplete: 50,
          removeOnFail: 100,
        },
      );

      this.logger.log(
        `AnalyticsRefreshCron scheduled (cron=\`${CRON_PATTERN}\`, queue=\`${QUEUE_NAME}\`)`,
      );
    } catch (err) {
      this.logger.error(
        `Failed to wire BullMQ refresh cron: ${(err as Error).message}`,
      );
      // Surface the failure during startup so an operator notices, but do
      // not crash the API — the analytics read paths remain functional.
    }
  }

  async onModuleDestroy(): Promise<void> {
    const closables: Array<Promise<unknown>> = [];
    if (this.worker) closables.push(this.worker.close());
    if (this.queueEvents) closables.push(this.queueEvents.close());
    if (this.queue) closables.push(this.queue.close());
    if (closables.length > 0) {
      await Promise.allSettled(closables);
    }
  }

  /**
   * Refresh every MV once. Called by the BullMQ worker on the
   * cron schedule, and directly by integration tests.
   *
   * Emits exactly one of:
   *   - `analytics.refresh.completed`        — all views refreshed OK
   *   - `analytics.refresh.partial-failure`  — at least one view failed
   * In the partial-failure case `completed` is ALSO emitted so
   * downstream consumers can observe "refresh finished at T" without
   * branching on the failure event.
   */
  async runOnce(): Promise<RefreshResult[]> {
    this.logger.log('Analytics MV refresh started');
    const results = await this.repo.refreshAll();
    const failures = results.filter((r) => !r.ok);
    const at = new Date();

    if (failures.length > 0) {
      this.logger.warn(
        `MV refresh had ${failures.length} failures: ${failures.map((f) => f.view).join(', ')}`,
      );
      this.bus.emit(ANALYTICS_REFRESH_EVENTS.PARTIAL_FAILURE, {
        at,
        failures,
      });
    }

    this.bus.emit(ANALYTICS_REFRESH_EVENTS.COMPLETED, { at, results });
    this.logger.log('Analytics MV refresh done');
    return results;
  }
}
