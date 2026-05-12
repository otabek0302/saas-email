import { Injectable } from '@nestjs/common';
import type { Prisma, Export, ExportFormat as PrismaExportFormat, ExportStatus as PrismaExportStatus } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service.js';

/**
 * S12 EXPORT-SERVICE — Prisma data access.
 *
 * Owns: exports table only. Cross-module record streaming goes through
 * DataPort (NOT a SQL join into S11's extracted_records).
 */
@Injectable()
export class ExportRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(data: Prisma.ExportUncheckedCreateInput): Promise<Export> {
    return this.prisma.export.create({ data });
  }

  findById(id: string): Promise<Export | null> {
    return this.prisma.export.findUnique({ where: { id } });
  }

  update(id: string, data: Prisma.ExportUncheckedUpdateInput): Promise<Export> {
    return this.prisma.export.update({ where: { id }, data });
  }

  listByWorkspace(workspaceId: string, limit = 50): Promise<Export[]> {
    return this.prisma.export.findMany({
      where: { workspaceId },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  }

  /**
   * For the expiry cron: find ready exports whose `expiresAt` is in the
   * past so we can flip them to `expired` and nullify the URL.
   */
  findExpired(now: Date, limit = 200): Promise<Export[]> {
    return this.prisma.export.findMany({
      where: {
        status: 'ready' satisfies PrismaExportStatus,
        expiresAt: { lt: now },
      },
      orderBy: { expiresAt: 'asc' },
      take: limit,
    });
  }

  cancelIfQueued(id: string): Promise<Prisma.BatchPayload> {
    return this.prisma.export.updateMany({
      where: { id, status: { in: ['queued', 'running'] satisfies PrismaExportStatus[] } },
      data: { status: 'cancelled' },
    });
  }

  // Re-exports for callers that need Prisma's enum types.
  static format(value: string): PrismaExportFormat {
    return value as PrismaExportFormat;
  }
}
