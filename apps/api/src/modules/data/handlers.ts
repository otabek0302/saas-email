import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import type { ApiSuccess, ExtractedFields, RecordStatus } from '@promptlab/types';
import { DataService } from './service.js';
import type { BulkAction } from './bulk.service.js';

/**
 * S11 DATA-SERVICE — REST handlers.
 *
 * Route prefix `api` is set globally by main.ts. All routes return the
 * canonical `{ success: true, data }` envelope.
 *
 * TODO(TASK-090): replace header-based auth stubs with the JWT AuthGuard
 *   from S1 once it lands. Same TODO applies across all modules.
 * TODO(TASK-091): role guard — Member role gets `restrictToConfirmed=true`.
 */
@Controller('inbox/extracted')
export class InboxExtractedController {
  constructor(private readonly data: DataService) {}

  // GET /api/inbox/extracted?status=needs-review&page=1&limit=50
  @Get()
  async list(@Req() req: FastifyRequest, @Query() q: ListQuery) {
    const workspaceId = readWorkspaceId(req);
    const role = readRole(req);
    const status = parseStatus(q.status);
    const result = await this.data.list({
      workspaceId,
      ...(status !== undefined ? { status } : {}),
      page: parseIntOrDefault(q.page, 1),
      limit: clampLimit(parseIntOrDefault(q.limit, 50)),
      restrictToConfirmed: role === 'workspace_member',
    });
    return ok(result.rows, { total: result.total, page: result.page, limit: result.limit });
  }

  // POST /api/inbox/extracted/search — FTS + faceted
  @Post('search')
  @HttpCode(200)
  async search(@Req() req: FastifyRequest, @Body() body: SearchBody) {
    const workspaceId = readWorkspaceId(req);
    const status = parseStatus(body.status);
    const result = await this.data.searchRecords({
      workspaceId,
      query: body.query ?? '',
      ...(status !== undefined ? { status } : {}),
      page: body.page ?? 1,
      limit: clampLimit(body.limit ?? 50),
    });
    return ok(
      { rows: result.rows, facets: result.facets },
      { total: result.total, page: result.page, limit: result.limit },
    );
  }

  // GET /api/inbox/extracted/:id — with source email for side panel
  @Get(':id')
  async getOne(@Param('id') id: string) {
    const result = await this.data.getSidePanel(id);
    return ok(result);
  }

  // PATCH /api/inbox/extracted/:id/fields — inline edit
  @Patch(':id/fields')
  async patchFields(
    @Req() req: FastifyRequest,
    @Param('id') id: string,
    @Body() body: { patch: Partial<Record<keyof ExtractedFields, unknown>> },
  ) {
    const userId = readUserId(req);
    const fields = await this.data.editFields({
      recordId: id,
      actorUserId: userId,
      patch: body.patch ?? {},
    });
    return ok({ fields });
  }

  @Post(':id/confirm')
  @HttpCode(200)
  async confirm(@Req() req: FastifyRequest, @Param('id') id: string) {
    const userId = readUserId(req);
    const row = await this.data.confirm(id, userId);
    return ok(row);
  }

  @Post(':id/reject')
  @HttpCode(200)
  async reject(@Req() req: FastifyRequest, @Param('id') id: string) {
    const userId = readUserId(req);
    const row = await this.data.reject(id, userId);
    return ok(row);
  }

  @Post(':id/reparse')
  @HttpCode(202)
  async reparse(@Req() req: FastifyRequest, @Param('id') id: string) {
    const userId = readUserId(req);
    const workspaceId = readWorkspaceId(req);
    // Route through bulk pipeline with a single id for unified eventing.
    const result = await this.data.bulkAction({
      workspaceId,
      actorUserId: userId,
      recordIds: [id],
      action: 'reparse',
    });
    return ok(result);
  }

  @Post('bulk')
  @HttpCode(200)
  async bulk(@Req() req: FastifyRequest, @Body() body: BulkBody) {
    const userId = readUserId(req);
    const workspaceId = readWorkspaceId(req);
    const result = await this.data.bulkAction({
      workspaceId,
      actorUserId: userId,
      recordIds: body.recordIds ?? [],
      action: body.action,
    });
    return ok(result);
  }
}

// ─── DTOs ────────────────────────────────────────────────────────

interface ListQuery {
  status?: string;
  page?: string;
  limit?: string;
}

interface SearchBody {
  query?: string;
  status?: string;
  page?: number;
  limit?: number;
}

interface BulkBody {
  recordIds: string[];
  action: BulkAction;
}

// ─── helpers ─────────────────────────────────────────────────────

function ok<T>(data: T, meta?: ApiSuccess<T>['meta']): ApiSuccess<T> {
  return meta ? { success: true, data, meta } : { success: true, data };
}

function parseStatus(value?: string): RecordStatus | undefined {
  if (!value) return undefined;
  if (value === 'needs-review' || value === 'confirmed' || value === 'rejected') return value;
  return undefined;
}

function parseIntOrDefault(value: string | undefined, def: number): number {
  if (!value) return def;
  const n = parseInt(value, 10);
  return Number.isFinite(n) && n > 0 ? n : def;
}

function clampLimit(n: number): number {
  return Math.min(Math.max(n, 1), 200);
}

// TODO(TASK-090): replace with proper AuthGuard / TenantGuard.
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

function readRole(req: FastifyRequest): string {
  // Default to admin until the auth guard wires real role claims (TASK-091).
  // Member-role restriction (only `confirmed` rows visible) is opt-in via
  // explicit header. The owner of a fresh workspace was getting filtered to
  // zero rows because every freshly-parsed record is `needs_review`.
  return (req.headers['x-workspace-role'] as string | undefined) ?? 'workspace_admin';
}
