import {
  Controller,
  Get,
  HttpException,
  HttpStatus,
  Logger,
  OnModuleDestroy,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import Redis, { type Redis as RedisClient } from 'ioredis';
import { PrismaService } from '../database/prisma.service.js';

interface HealthSnapshot {
  status: 'ok' | 'degraded';
  service: 'promptlab-api';
  timestamp: string;
  checks: {
    db: 'ok' | 'fail';
    redis: 'ok' | 'fail';
  };
}

/**
 * GET /health — readiness probe used by docker compose, k8s, and uptime
 * monitors. Lightweight by design (no auth, sub-50ms typical) but does
 * real liveness checks for DB + Redis so a "200" actually means the
 * service can handle traffic.
 *
 * Cached for 5 seconds to keep aggressive pollers from hammering the
 * database. Returns 503 if either dependency is unreachable.
 */
@Controller('health')
@SkipThrottle()
export class HealthController implements OnModuleDestroy {
  private readonly logger = new Logger(HealthController.name);
  private cached: { snapshot: HealthSnapshot; expiresAt: number } | null = null;
  private redis: RedisClient | null = null;
  private static readonly CACHE_MS = 5_000;

  constructor(private readonly prisma: PrismaService) {}

  async onModuleDestroy(): Promise<void> {
    if (this.redis) {
      this.redis.disconnect();
      this.redis = null;
    }
  }

  @Get()
  async check(): Promise<HealthSnapshot> {
    const now = Date.now();
    if (this.cached && this.cached.expiresAt > now) {
      return this.maybeFail(this.cached.snapshot);
    }

    const [dbStatus, redisStatus] = await Promise.all([this.checkDb(), this.checkRedis()]);
    const snapshot: HealthSnapshot = {
      status: dbStatus === 'ok' && redisStatus === 'ok' ? 'ok' : 'degraded',
      service: 'promptlab-api',
      timestamp: new Date().toISOString(),
      checks: { db: dbStatus, redis: redisStatus },
    };
    this.cached = { snapshot, expiresAt: now + HealthController.CACHE_MS };
    return this.maybeFail(snapshot);
  }

  private maybeFail(snapshot: HealthSnapshot): HealthSnapshot {
    if (snapshot.status === 'ok') return snapshot;
    // Surface 503 so orchestrators correctly mark the instance unhealthy.
    throw new HttpException(snapshot, HttpStatus.SERVICE_UNAVAILABLE);
  }

  private async checkDb(): Promise<'ok' | 'fail'> {
    try {
      await this.prisma.$queryRawUnsafe('SELECT 1');
      return 'ok';
    } catch (err) {
      this.logger.warn(`health: db check failed: ${(err as Error).message}`);
      return 'fail';
    }
  }

  private async checkRedis(): Promise<'ok' | 'fail'> {
    try {
      const client = this.getRedis();
      const reply = await client.ping();
      return reply === 'PONG' ? 'ok' : 'fail';
    } catch (err) {
      this.logger.warn(`health: redis check failed: ${(err as Error).message}`);
      return 'fail';
    }
  }

  /**
   * Lazy-create a tiny dedicated ioredis client for health checks. We
   * avoid sharing the BullMQ-owned connection — it's optimized for
   * blocking queue ops and has different timeout semantics. This client
   * is single-purpose and only used for `PING`.
   */
  private getRedis(): RedisClient {
    if (this.redis) return this.redis;
    const url = process.env['REDIS_URL'] ?? 'redis://localhost:6379';
    this.redis = new Redis(url, {
      lazyConnect: false,
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      connectTimeout: 2_000,
      // Silent reconnect — health endpoint already surfaces errors.
      retryStrategy: () => 1_000,
    });
    // Avoid unhandled-error warnings in logs; we report via the health response.
    this.redis.on('error', () => undefined);
    return this.redis;
  }
}
