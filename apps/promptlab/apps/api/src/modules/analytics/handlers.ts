import {
  Controller,
  ForbiddenException,
  Get,
  Query,
  Req,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { AnalyticsService } from './service.js';

/**
 * S5 ANALYTICS-SERVICE — admin HTTP surface.
 *
 * Routes (all SUPER_ADMIN only):
 *   GET /api/admin/analytics/mrr
 *   GET /api/admin/analytics/trial-funnel?windowDays=30
 *   GET /api/admin/analytics/sync-health
 *   GET /api/admin/analytics/llm-cost?days=30
 *   GET /api/admin/analytics/exports?days=30
 *
 * Auth context attached by upstream guard. The skeleton reads
 * `req.user.platformRole` to enforce super_admin.
 */

type AuthedRequest = FastifyRequest & {
  user?: {
    id: string;
    platformRole: 'user' | 'super_admin';
  };
};

@Controller('admin/analytics')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  private requireSuperAdmin(req: AuthedRequest): void {
    if (!req.user || req.user.platformRole !== 'super_admin') {
      throw new ForbiddenException('SUPER_ADMIN required');
    }
  }

  @Get('mrr')
  async mrr(@Req() req: AuthedRequest) {
    this.requireSuperAdmin(req);
    return { success: true, data: await this.analytics.getMrrSnapshot() };
  }

  @Get('trial-funnel')
  async trialFunnel(@Req() req: AuthedRequest, @Query('windowDays') windowDays?: string) {
    this.requireSuperAdmin(req);
    const days = Math.min(Math.max(parseInt(windowDays ?? '30', 10) || 30, 1), 365);
    return { success: true, data: await this.analytics.getTrialFunnel(days) };
  }

  @Get('sync-health')
  async syncHealth(@Req() req: AuthedRequest, @Query('limit') limit?: string) {
    this.requireSuperAdmin(req);
    const n = Math.min(Math.max(parseInt(limit ?? '100', 10) || 100, 1), 500);
    return { success: true, data: await this.analytics.getSyncHealth(n) };
  }

  @Get('llm-cost')
  async llmCost(@Req() req: AuthedRequest, @Query('days') days?: string) {
    this.requireSuperAdmin(req);
    const n = Math.min(Math.max(parseInt(days ?? '30', 10) || 30, 1), 365);
    return { success: true, data: await this.analytics.getLlmCost(n) };
  }

  @Get('exports')
  async exports(@Req() req: AuthedRequest, @Query('days') days?: string) {
    this.requireSuperAdmin(req);
    const n = Math.min(Math.max(parseInt(days ?? '30', 10) || 30, 1), 365);
    return { success: true, data: await this.analytics.getExports(n) };
  }
}
