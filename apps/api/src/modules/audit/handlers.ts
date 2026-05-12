import {
  Controller,
  ForbiddenException,
  Get,
  Param,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { AuditService } from './service.js';
import { PortabilityService } from './portability.service.js';

/**
 * S4 AUDIT-SERVICE — HTTP surface.
 *
 * Routes:
 *   GET /api/audit/self                — paginated self audit
 *   GET /api/audit/self/export         — CSV streaming (GDPR portability)
 *   GET /api/audit/workspace/:id       — owner/admin only
 *
 * Auth context is assumed to be attached by an upstream auth guard
 * (TASK-010 / IdentityGuard). For the skeleton we read it off the
 * request directly with TODO markers.
 */

type AuthedRequest = FastifyRequest & {
  user?: {
    id: string;
    platformRole: 'user' | 'super_admin';
    workspaceMemberships: Array<{ workspaceId: string; role: 'owner' | 'admin' | 'member' }>;
  };
};

@Controller('audit')
export class AuditController {
  constructor(
    private readonly audit: AuditService,
    private readonly portability: PortabilityService,
  ) {}

  @Get('self')
  async listSelf(
    @Req() req: AuthedRequest,
    @Query('action') action?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
  ) {
    const user = req.user;
    if (!user) throw new ForbiddenException('Unauthenticated');

    const rows = await this.audit.listSelf(user.id, {
      ...(action ? { action } : {}),
      ...(dateFrom ? { dateFrom: new Date(dateFrom) } : {}),
      ...(dateTo ? { dateTo: new Date(dateTo) } : {}),
      ...(cursor ? { cursor } : {}),
      limit: limit ? Math.min(parseInt(limit, 10) || 50, 200) : 50,
    });
    return { success: true, data: rows };
  }

  @Get('self/export')
  async exportSelf(@Req() req: AuthedRequest, @Res() reply: FastifyReply) {
    const user = req.user;
    if (!user) throw new ForbiddenException('Unauthenticated');

    // TODO(TASK-052): switch to true streaming response once the
    // CSV streaming impl in portability.service.ts is wired.
    const result = await this.portability.exportForActor(user.id);
    return reply
      .header('Content-Type', 'application/json')
      .send({ success: true, data: result });
  }

  @Get('workspace/:id')
  async listWorkspace(
    @Req() req: AuthedRequest,
    @Param('id') workspaceId: string,
    @Query('action') action?: string,
    @Query('actorId') actorId?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
  ) {
    const user = req.user;
    if (!user) throw new ForbiddenException('Unauthenticated');

    const membership = user.workspaceMemberships.find(
      (m: { workspaceId: string; role: 'owner' | 'admin' | 'member' }) =>
        m.workspaceId === workspaceId,
    );
    const isOwnerOrAdmin = membership?.role === 'owner' || membership?.role === 'admin';
    const isSuperAdmin = user.platformRole === 'super_admin';

    if (!isOwnerOrAdmin && !isSuperAdmin) {
      throw new ForbiddenException('Insufficient permissions for workspace audit');
    }

    const rows = await this.audit.listWorkspace(
      workspaceId,
      user.id,
      {
        ...(action ? { action } : {}),
        ...(actorId ? { actorId } : {}),
        ...(dateFrom ? { dateFrom: new Date(dateFrom) } : {}),
        ...(dateTo ? { dateTo: new Date(dateTo) } : {}),
        ...(cursor ? { cursor } : {}),
        limit: limit ? Math.min(parseInt(limit, 10) || 50, 200) : 50,
      },
      {
        isCrossWorkspaceAdmin: isSuperAdmin && !isOwnerOrAdmin,
        ip: (req.ip as string | undefined) ?? null,
        userAgent: req.headers['user-agent'] ?? null,
      },
    );
    return { success: true, data: rows };
  }
}
