import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import type { ApiSuccess, ExportFormat, Plan } from '@promptlab/types';
import { ExportService } from './service.js';

/**
 * S12 EXPORT-SERVICE — REST handlers.
 *
 * Endpoints:
 *   POST /api/exports                  — create + enqueue
 *   GET  /api/exports                  — list for workspace
 *   GET  /api/exports/:id              — get status
 *   POST /api/exports/:id/cancel       — cancel queued/running
 *   GET  /api/exports/:id/download     — signed URL (audit-logged)
 *
 * External dependency: JWT guard (S1 Identity) + PaymentPort.getSubscription
 *   (S6 Payment). Header reads here are a stub for the dev shell — the live
 *   plan must come from PaymentPort, not headers, once those modules ship.
 */
@Controller('exports')
export class ExportController {
  constructor(private readonly export_: ExportService) {}

  @Post()
  @HttpCode(202)
  async create(@Req() req: FastifyRequest, @Body() body: CreateExportBody) {
    const userId = readUserId(req);
    const workspaceId = readWorkspaceId(req);
    const plan = readPlan(req);
    const result = await this.export_.createWithPlanGate({
      workspaceId,
      createdByUserId: userId,
      plan,
      format: (body.format ?? 'csv') as ExportFormat,
      filterSnapshot: body.filter ?? {},
    });
    return ok(result);
  }

  @Get()
  async list(@Req() req: FastifyRequest) {
    const workspaceId = readWorkspaceId(req);
    const rows = await this.export_.listForWorkspace(workspaceId);
    return ok(rows);
  }

  @Get(':id')
  async getOne(@Param('id') id: string) {
    const row = await this.export_.get(id);
    if (!row) {
      // Use canonical 404 shape — Nest will translate
      throw new UnauthorizedException({ code: 'EXPORT_NOT_FOUND', message: 'Export not found' });
    }
    return ok(row);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  async cancel(@Param('id') id: string) {
    return ok(await this.export_.cancel(id));
  }

  @Get(':id/download')
  async download(@Req() req: FastifyRequest, @Param('id') id: string) {
    const userId = readUserId(req);
    const result = await this.export_.download({ exportId: id, actorUserId: userId });
    return ok({ url: result.url, expiresAt: result.expiresAt.toISOString() });
  }
}

// ─── DTOs ────────────────────────────────────────────────────────

interface CreateExportBody {
  format?: 'csv' | 'xlsx';
  filter?: Record<string, unknown>;
}

// ─── helpers ─────────────────────────────────────────────────────

function ok<T>(data: T): ApiSuccess<T> {
  return { success: true, data };
}

function readUserId(req: FastifyRequest): string {
  const v = (req.headers['x-user-id'] as string | undefined) ?? '';
  if (!v) throw new UnauthorizedException({ code: 'UNAUTHENTICATED', message: 'Authentication required' });
  return v;
}

function readWorkspaceId(req: FastifyRequest): string {
  const v = (req.headers['x-workspace-id'] as string | undefined) ?? '';
  if (!v) throw new UnauthorizedException({ code: 'NO_WORKSPACE', message: 'Workspace context required' });
  return v;
}

function readPlan(req: FastifyRequest): Plan {
  const v = (req.headers['x-plan'] as string | undefined) ?? 'free';
  if (v === 'trial' || v === 'free' || v === 'pro' || v === 'enterprise' || v === 'custom') return v;
  return 'free';
}
