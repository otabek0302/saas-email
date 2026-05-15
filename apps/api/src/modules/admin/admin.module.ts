import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller.js';
import { AdminGuard } from './admin.guard.js';
import { AdminRepository } from './admin.repository.js';
import { AdminService } from './admin.service.js';

/**
 * S13 ADMIN-SERVICE — module wiring.
 *
 * Provides the platform-admin REST surface (`/api/admin/*`). Reads
 * span multiple tables for reporting; mutations either touch admin-
 * owned tables (feature flags) or emit events the audit module
 * persists. PrismaService is provided globally by DatabaseModule.
 *
 * Guard is provided here (not globally) so other modules don't
 * accidentally inherit admin-only gating. Each admin route opts in
 * via `@UseGuards(AdminGuard)` on the controller.
 */
@Module({
  controllers: [AdminController],
  providers: [AdminRepository, AdminService, AdminGuard],
  exports: [AdminService],
})
export class AdminModule {}
