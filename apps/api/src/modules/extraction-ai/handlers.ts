import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import type { ApiSuccess } from '@promptlab/types';
import { ExtractionService } from './service.js';

/**
 * S10 EXTRACTION-AI — REST handlers.
 *
 * Endpoints:
 *   POST   /api/extractions/rules
 *   GET    /api/extractions/rules
 *   GET    /api/extractions/rules/:id
 *   PATCH  /api/extractions/rules/:id
 *   DELETE /api/extractions/rules/:id          (archive — not destructive)
 *   POST   /api/extractions/rules/:id/preview
 *   POST   /api/extractions/rules/:id/run
 *   POST   /api/extractions/runs/:id/cancel
 *   GET    /api/extractions/rules/:id/runs
 *
 * Auth is handled globally via the onRequest hook (Bearer JWT → x-user-id).
 * A NestJS-level AuthGuard is still pending.
 */
@Controller('extractions/rules')
export class ExtractionRulesController {
  constructor(private readonly extraction: ExtractionService) {}

  @Post()
  async create(@Req() req: FastifyRequest, @Body() body: CreateRuleBody) {
    const userId = readUserId(req);
    const workspaceId = readWorkspaceId(req);
    const rule = await this.extraction.createRule({
      workspaceId,
      userId,
      name: body.name,
      dataTypes: body.dataTypes ?? [],
      filters: body.filters ?? {},
      bodyConsentAt: body.bodyConsent ? new Date() : null,
    });
    return ok(rule);
  }

  @Get()
  async list(@Req() req: FastifyRequest) {
    const workspaceId = readWorkspaceId(req);
    const rules = await this.extraction.listRules(workspaceId);
    return ok(rules);
  }

  @Get(':id')
  async getOne(@Param('id') id: string) {
    return ok(await this.extraction.getRule(id));
  }

  @Patch(':id')
  async update(@Param('id') id: string, @Body() body: { name?: string; filters?: Record<string, unknown> }) {
    return ok(await this.extraction.updateRule(id, body));
  }

  @Delete(':id')
  @HttpCode(200)
  async archive(@Param('id') id: string) {
    return ok(await this.extraction.archiveRule(id));
  }

  @Post(':id/preview')
  @HttpCode(200)
  async preview(@Param('id') id: string, @Body() body: { sampleSize?: number }) {
    return ok(await this.extraction.previewRule({ ruleId: id, sampleSize: body.sampleSize ?? 20 }));
  }

  @Post(':id/run')
  @HttpCode(202)
  async run(@Param('id') id: string, @Body() body: { rawEmailIds?: string[] }) {
    return ok(
      await this.extraction.runRule({
        ruleId: id,
        ...(body.rawEmailIds !== undefined ? { rawEmailIds: body.rawEmailIds } : {}),
      }),
    );
  }

  @Get(':id/runs')
  async listRuns(@Param('id') id: string) {
    return ok(await this.extraction.listRunsForRule(id));
  }
}

@Controller('extractions/runs')
export class ExtractionRunsController {
  constructor(private readonly extraction: ExtractionService) {}

  @Post(':id/cancel')
  @HttpCode(200)
  async cancel(@Param('id') id: string) {
    return ok(await this.extraction.cancelRun(id));
  }
}

// ─── DTOs ────────────────────────────────────────────────────────

interface CreateRuleBody {
  name: string;
  dataTypes?: string[];
  filters?: Record<string, unknown>;
  /** GDPR: explicit consent to parse email body, not just metadata. */
  bodyConsent?: boolean;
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
