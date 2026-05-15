import { Module } from '@nestjs/common';
import { WorkspaceModule } from '../workspace/workspace.module.js';
import { PaymentModule } from '../payment/payment.module.js';
import { DashboardController } from './dashboard.controller.js';
import { DashboardService } from './dashboard.service.js';

/**
 * Dashboard rollup module (TASK-095).
 *
 * Single read-only endpoint that aggregates per-workspace counts and
 * the latest extracted records for the home view. No new tables — all
 * counts come from existing module tables via the shared PrismaService
 * (provided globally by DatabaseModule).
 *
 * Cross-module dependencies:
 *   - PaymentModule exports TrialService (re-used for trial.* fields).
 *   - WorkspaceModule imported transitively for ports if guards/middleware
 *     land later. Today the ownership check is a direct Prisma lookup.
 *
 * Per the hybrid contract (no cross-module SQL JOINs), every count is
 * a separate scoped query — Promise.all keeps wall-clock under one round
 * trip to the DB pool.
 */
@Module({
  imports: [WorkspaceModule, PaymentModule],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
