import {
  BadRequestException,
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
import { EXPORT_FORMATS, type ApiSuccess, type ExportFormat, type Plan } from '@promptlab/types';
import { ExportService } from './service.js';
import { PaymentService } from '../payment/service.js';
import { WorkspaceService } from '../workspace/service.js';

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
  constructor(
    private readonly export_: ExportService,
    private readonly payment: PaymentService,
    private readonly workspaces: WorkspaceService,
  ) {}

  @Post()
  @HttpCode(202)
  async create(@Req() req: FastifyRequest, @Body() body: CreateExportBody) {
    const userId = readUserId(req);
    const workspaceId = readWorkspaceId(req);
    const format = parseFormat(body.format);
    // Source plan from PaymentService so trialing accounts get every
    // format unlocked. Falls back to the workspace's `plan` column when
    // no subscription row exists (fresh trial signups), and finally the
    // `x-plan` header for legacy E2E fixtures.
    const plan = await resolvePlan(req, workspaceId, this.payment, this.workspaces);
    const result = await this.export_.createWithPlanGate({
      workspaceId,
      createdByUserId: userId,
      plan,
      format,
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
  format?: string;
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

function isPlan(v: string): v is Plan {
  return v === 'trial' || v === 'free' || v === 'pro' || v === 'enterprise' || v === 'custom';
}

function readPlanHeader(req: FastifyRequest): Plan | null {
  const v = (req.headers['x-plan'] as string | undefined) ?? '';
  return isPlan(v) ? v : null;
}

/**
 * Resolve the active billing plan for the workspace.
 *
 * Lookup order:
 *   1. PaymentService.getPlan — authoritative once a Subscription row
 *      exists (Stripe checkout completed, trial seeded, etc).
 *   2. WorkspaceService.plan — for fresh accounts where TrialService has
 *      seeded the workspace's `plan='trial'` but the Subscription row
 *      hasn't been created yet (race between signup + payment seed).
 *   3. `x-plan` header — legacy E2E fixtures predating PaymentModule.
 *   4. `'free'` — safest default.
 */
async function resolvePlan(
  req: FastifyRequest,
  workspaceId: string,
  payment: PaymentService,
  workspaces: WorkspaceService,
): Promise<Plan> {
  try {
    const { plan, subscription } = await payment.getPlan(workspaceId);
    if (subscription) return plan;
  } catch {
    // PaymentService unavailable (e.g. unit-test harness) — fall through.
  }
  try {
    const ws = await workspaces.getWorkspace(workspaceId);
    if (ws?.plan && isPlan(ws.plan)) return ws.plan;
  } catch {
    // Workspace lookup failed — fall through.
  }
  return readPlanHeader(req) ?? 'free';
}

function parseFormat(raw: string | undefined): ExportFormat {
  const candidate = (raw ?? 'csv').toLowerCase();
  if ((EXPORT_FORMATS as readonly string[]).includes(candidate)) {
    return candidate as ExportFormat;
  }
  throw new BadRequestException({
    code: 'UNSUPPORTED_FORMAT',
    message: `Format '${raw}' is not supported. Expected one of: ${EXPORT_FORMATS.join(', ')}.`,
  });
}
