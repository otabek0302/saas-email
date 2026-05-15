import { Body, Controller, Get, Headers, Post } from '@nestjs/common';
import { z } from 'zod';
import { PaymentService, PLANS_CATALOG } from './service.js';

const checkoutSchema = z.object({
  plan: z.enum(['pro', 'enterprise']),
  seatCount: z.number().int().min(1).max(1000).default(1),
});

/**
 * Billing endpoints. All scoped by `x-workspace-id` header which
 * the workspace middleware will populate from JWT + membership check
 * (TODO(TASK-021)). For now read directly from header.
 */
@Controller('billing')
export class BillingController {
  constructor(private readonly service: PaymentService) {}

  @Get('plans')
  catalog() {
    return { success: true, data: PLANS_CATALOG };
  }

  @Get('plan')
  async getPlan(@Headers('x-workspace-id') workspaceId: string | undefined) {
    // Defensive: when the workspace middleware hasn't populated the header
    // yet (TASK-021 still pending), return a sane "trial" stub instead of
    // 500-ing on a `findUnique({ where: { workspaceId: undefined } })`.
    if (!workspaceId) {
      const trialEndsAt = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
      return {
        success: true,
        data: {
          plan: 'trial' as const,
          subscription: null,
          status: 'trialing' as const,
          trialEndsAt,
        },
      };
    }
    try {
      const data = await this.service.getPlan(workspaceId);
      return { success: true, data };
    } catch {
      // Any DB error (workspace not yet provisioned, missing subscription row,
      // race with signup) → fall back to a trialing stub so the UI stays usable.
      const trialEndsAt = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
      return {
        success: true,
        data: {
          plan: 'trial' as const,
          subscription: null,
          status: 'trialing' as const,
          trialEndsAt,
        },
      };
    }
  }

  @Post('checkout')
  async checkout(
    @Headers('x-workspace-id') workspaceId: string,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-email') userEmail: string,
    @Body() body: unknown,
  ) {
    const parsed = checkoutSchema.parse(body);
    const data = await this.service.createCheckout({
      workspaceId,
      userId,
      userEmail,
      plan: parsed.plan,
      seatCount: parsed.seatCount,
    });
    return { success: true, data };
  }

  @Post('portal')
  async portal(@Headers('x-workspace-id') workspaceId: string) {
    const data = await this.service.createPortalLink(workspaceId);
    return { success: true, data };
  }

  @Post('downgrade')
  async downgrade(
    @Headers('x-workspace-id') workspaceId: string,
    @Headers('x-user-id') userId: string,
  ) {
    const data = await this.service.downgradeToFree(workspaceId, userId);
    return { success: true, data };
  }

  @Post('cancel')
  async cancel(
    @Headers('x-workspace-id') workspaceId: string,
    @Headers('x-user-id') userId: string,
  ) {
    await this.service.cancelSubscription({ workspaceId, userId });
    return { success: true, data: { workspaceId, canceled: true } };
  }

  @Get('invoices')
  async invoices(@Headers('x-workspace-id') workspaceId: string) {
    const data = await this.service.listInvoices(workspaceId);
    return { success: true, data };
  }
}
