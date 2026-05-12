import { Injectable } from '@nestjs/common';
import type { Prisma, Notification } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service.js';

/**
 * S2 NOTIFICATION-SERVICE — Prisma data access.
 *
 * Owns: notifications. The `notification_preferences` table is virtual
 * for MVP (preferences live on a single jsonb-style projection — TODO).
 * NEVER joins to non-S2 tables.
 */
@Injectable()
export class NotificationRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(data: Prisma.NotificationUncheckedCreateInput): Promise<Notification> {
    return this.prisma.notification.create({ data });
  }

  createMany(
    rows: ReadonlyArray<Prisma.NotificationUncheckedCreateInput>,
  ): Promise<{ count: number; ids: string[] }> {
    // Prisma.createMany doesn't return ids — fan out via $transaction for id capture.
    return this.prisma.$transaction(async (tx) => {
      const created = await Promise.all(rows.map((row) => tx.notification.create({ data: row })));
      return { count: created.length, ids: created.map((n) => n.id) };
    });
  }

  listForUser(
    userId: string,
    opts: { limit: number; cursor?: string; unreadOnly?: boolean },
  ): Promise<Notification[]> {
    return this.prisma.notification.findMany({
      where: {
        userId,
        channel: 'in_app',
        ...(opts.unreadOnly ? { readAt: null } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: opts.limit,
      ...(opts.cursor ? { cursor: { id: opts.cursor }, skip: 1 } : {}),
    });
  }

  countUnreadForUser(userId: string): Promise<number> {
    return this.prisma.notification.count({
      where: { userId, channel: 'in_app', readAt: null },
    });
  }

  findById(id: string): Promise<Notification | null> {
    return this.prisma.notification.findUnique({ where: { id } });
  }

  markRead(id: string, userId: string): Promise<Prisma.BatchPayload> {
    return this.prisma.notification.updateMany({
      where: { id, userId, readAt: null },
      data: { readAt: new Date() },
    });
  }

  markAllRead(userId: string): Promise<Prisma.BatchPayload> {
    return this.prisma.notification.updateMany({
      where: { userId, readAt: null, channel: 'in_app' },
      data: { readAt: new Date() },
    });
  }

  markSent(id: string, providerMessageId: string): Promise<Notification> {
    return this.prisma.notification.update({
      where: { id },
      data: { status: 'sent', providerMessageId },
    });
  }

  markFailed(id: string): Promise<Notification> {
    return this.prisma.notification.update({
      where: { id },
      data: { status: 'failed' },
    });
  }
}
