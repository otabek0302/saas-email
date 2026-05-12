import { Injectable } from '@nestjs/common';
import type { Prisma, SyncJob } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service.js';

/**
 * S9 SYNC-SERVICE — Prisma data access for sync_jobs.
 *
 * Raw emails have their own repository (raw-email.repository.ts) to keep
 * the sync-job control plane separate from the raw-data plane.
 *
 * Owns: sync_jobs. NEVER joins to S8 (email_accounts) or S11 (extraction).
 */
@Injectable()
export class SyncRepository {
  constructor(private readonly prisma: PrismaService) {}

  findJobById(id: string): Promise<SyncJob | null> {
    return this.prisma.syncJob.findUnique({ where: { id } });
  }

  findLatestForAccount(accountId: string): Promise<SyncJob | null> {
    return this.prisma.syncJob.findFirst({
      where: { accountId },
      orderBy: { startedAt: 'desc' },
    });
  }

  findLatestActiveForAccount(accountId: string): Promise<SyncJob | null> {
    return this.prisma.syncJob.findFirst({
      where: { accountId, status: { in: ['pending', 'running', 'paused'] } },
      orderBy: { startedAt: 'desc' },
    });
  }

  listHistoryForAccount(accountId: string, limit = 50): Promise<SyncJob[]> {
    return this.prisma.syncJob.findMany({
      where: { accountId },
      orderBy: { startedAt: 'desc' },
      take: limit,
    });
  }

  createJob(data: Prisma.SyncJobUncheckedCreateInput): Promise<SyncJob> {
    return this.prisma.syncJob.create({ data });
  }

  updateJob(
    id: string,
    data: Prisma.SyncJobUncheckedUpdateInput,
  ): Promise<SyncJob> {
    return this.prisma.syncJob.update({ where: { id }, data });
  }

  setStatus(
    id: string,
    status: 'pending' | 'running' | 'paused' | 'completed' | 'failed',
  ): Promise<SyncJob> {
    return this.prisma.syncJob.update({ where: { id }, data: { status } });
  }

  /** Persist cursor checkpoint — called frequently during backfill. */
  setCursor(id: string, cursor: string, processedDelta: number): Promise<SyncJob> {
    return this.prisma.syncJob.update({
      where: { id },
      data: {
        cursor,
        messagesProcessed: { increment: processedDelta },
      },
    });
  }

  incrementErrorCount(id: string, lastError: string): Promise<SyncJob> {
    return this.prisma.syncJob.update({
      where: { id },
      data: {
        errorCount: { increment: 1 },
        lastError,
      },
    });
  }

  pauseActiveJobsForAccount(accountId: string): Promise<Prisma.BatchPayload> {
    return this.prisma.syncJob.updateMany({
      where: { accountId, status: { in: ['pending', 'running'] } },
      data: { status: 'paused' },
    });
  }

  resumePausedJobsForAccount(accountId: string): Promise<Prisma.BatchPayload> {
    return this.prisma.syncJob.updateMany({
      where: { accountId, status: 'paused' },
      data: { status: 'pending' },
    });
  }
}
