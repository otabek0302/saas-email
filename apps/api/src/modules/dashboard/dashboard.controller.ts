import {
  BadRequestException,
  Controller,
  Get,
  Headers,
  UnauthorizedException,
} from '@nestjs/common';
import type { ApiSuccess } from '@promptlab/types';
import { DashboardService, type DashboardSummary } from './dashboard.service.js';

/**
 * GET /api/dashboard/summary — single rollup endpoint used by the web home
 * page. Returns the canonical `{ success, data }` envelope.
 *
 * Auth: Bearer JWT decoded by the Fastify onRequest hook in server.ts;
 * the userId arrives as `x-user-id` header. Missing token → 401.
 *
 * Workspace scoping: the caller must send `X-Workspace-Id` explicitly
 * (the same convention used by S11 inbox endpoints) — multi-workspace
 * users can't be inferred server-side.
 */
@Controller()
export class DashboardController {
  constructor(private readonly service: DashboardService) {}

  @Get('dashboard/summary')
  async summary(
    @Headers('x-user-id') userId: string | undefined,
    @Headers('x-workspace-id') workspaceId: string | undefined,
  ): Promise<ApiSuccess<DashboardSummary>> {
    if (!userId) {
      throw new UnauthorizedException({
        code: 'UNAUTHENTICATED',
        message: 'Authentication required',
      });
    }
    if (!workspaceId) {
      throw new BadRequestException({
        code: 'WORKSPACE_REQUIRED',
        message: 'X-Workspace-Id header is required',
      });
    }
    const data = await this.service.summarize(userId, workspaceId);
    return { success: true, data };
  }
}
