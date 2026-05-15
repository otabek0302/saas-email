import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import type { ApiSuccess } from '@promptlab/types';
import { AdminGuard, AdminRoles, readAdminAuth } from './admin.guard.js';
import { AdminService } from './admin.service.js';

/**
 * S13 ADMIN-SERVICE — REST handlers.
 *
 * Global prefix `/api` is set in `main.ts`, so the canonical surface is:
 *   GET  /api/admin/kpis
 *   GET  /api/admin/users
 *   GET  /api/admin/users/:id
 *   POST /api/admin/users/:id/suspend
 *   POST /api/admin/users/:id/unsuspend
 *   GET  /api/admin/workspaces
 *   GET  /api/admin/audit
 *   GET  /api/admin/feature-flags
 *   POST /api/admin/feature-flags/:key/toggle
 *   GET  /api/admin/super/platform   (SUPER_ADMIN only)
 *
 * Every route is gated by {@link AdminGuard}. The default policy allows
 * ADMIN and SUPER_ADMIN; the `@AdminRoles(...)` decorator narrows
 * sensitive routes.
 */
@Controller('admin')
@UseGuards(AdminGuard)
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  // ─── dashboard ──────────────────────────────────────────────────
  @Get('kpis')
  async getKpis() {
    const data = await this.admin.getKpis();
    return ok(data);
  }

  // ─── users ──────────────────────────────────────────────────────
  @Get('users')
  async listUsers(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
  ) {
    const result = await this.admin.listUsers({
      page: parseInt(page ?? '0', 10),
      limit: parseInt(limit ?? '25', 10),
      ...(search ? { search } : {}),
    });
    return ok(result);
  }

  @Get('users/:id')
  async getUser(@Param('id') id: string) {
    const data = await this.admin.getUser(id);
    return ok(data);
  }

  @Post('users/:id/suspend')
  @HttpCode(200)
  async suspendUser(@Req() req: FastifyRequest, @Param('id') id: string) {
    const auth = readAdminAuth(req);
    const data = await this.admin.setUserStatus(auth.userId, id, 'suspended');
    return ok(data);
  }

  @Post('users/:id/unsuspend')
  @HttpCode(200)
  async unsuspendUser(@Req() req: FastifyRequest, @Param('id') id: string) {
    const auth = readAdminAuth(req);
    const data = await this.admin.setUserStatus(auth.userId, id, 'active');
    return ok(data);
  }

  @Patch('users/:id/plan')
  @HttpCode(200)
  async updateUserPlan(
    @Req() req: FastifyRequest,
    @Param('id') id: string,
    @Body() body: { plan?: string } = {},
  ) {
    const auth = readAdminAuth(req);
    const data = await this.admin.updateUserPlan(auth.userId, id, body.plan ?? '');
    return ok(data);
  }

  @Delete('users/:id')
  @HttpCode(200)
  async deleteUser(@Req() req: FastifyRequest, @Param('id') id: string) {
    const auth = readAdminAuth(req);
    const data = await this.admin.deleteUser(auth.userId, auth.role, id);
    return ok(data);
  }

  // ─── workspaces ─────────────────────────────────────────────────
  @Get('workspaces')
  async listWorkspaces(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
  ) {
    const data = await this.admin.listWorkspaces({
      page: parseInt(page ?? '0', 10),
      limit: parseInt(limit ?? '25', 10),
      ...(search ? { search } : {}),
    });
    return ok(data);
  }

  // ─── audit ──────────────────────────────────────────────────────
  @Get('audit')
  async listAudit(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('action') action?: string,
    @Query('actorId') actorId?: string,
  ) {
    const data = await this.admin.listAudit({
      page: parseInt(page ?? '0', 10),
      limit: parseInt(limit ?? '50', 10),
      ...(action ? { action } : {}),
      ...(actorId ? { actorId } : {}),
    });
    return ok(data);
  }

  // ─── feature flags ──────────────────────────────────────────────
  @Get('feature-flags')
  async listFeatureFlags() {
    const data = await this.admin.listFeatureFlags();
    return ok(data);
  }

  @Post('feature-flags/:key/toggle')
  @HttpCode(200)
  async toggleFeatureFlag(
    @Req() req: FastifyRequest,
    @Param('key') key: string,
    @Body() _body: Record<string, unknown> = {},
  ) {
    const auth = readAdminAuth(req);
    const data = await this.admin.toggleFeatureFlag(auth.userId, key);
    return ok(data);
  }

  // ─── super-admin only ───────────────────────────────────────────
  @Get('super/platform')
  @AdminRoles('SUPER_ADMIN')
  async getPlatform() {
    const data = await this.admin.getPlatformOverview();
    return ok(data);
  }
}

function ok<T>(data: T): ApiSuccess<T> {
  return { success: true, data };
}
