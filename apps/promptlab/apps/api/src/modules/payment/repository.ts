import { Injectable } from '@nestjs/common';
import type { Prisma, Subscription, Invoice } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service.js';

/**
 * S6 PAYMENT-SERVICE — data access.
 *
 * Touches only: subscriptions, invoices. Workspace lookups go via
 * WorkspacePort (cross-module).
 */
@Injectable()
export class PaymentRepository {
  constructor(private readonly prisma: PrismaService) {}

  // ─── Subscriptions ─────────────────────────────────────────────

  async findByWorkspaceId(workspaceId: string): Promise<Subscription | null> {
    return this.prisma.subscription.findUnique({ where: { workspaceId } });
  }

  async create(data: Prisma.SubscriptionUncheckedCreateInput): Promise<Subscription> {
    return this.prisma.subscription.create({ data });
  }

  async update(
    workspaceId: string,
    data: Prisma.SubscriptionUpdateInput,
  ): Promise<Subscription> {
    return this.prisma.subscription.update({ where: { workspaceId }, data });
  }

  async findExpiringTrials(beforeDate: Date): Promise<Subscription[]> {
    return this.prisma.subscription.findMany({
      where: {
        status: 'trialing',
        trialEndsAt: { lte: beforeDate },
      },
    });
  }

  async findExpiredTrials(now: Date): Promise<Subscription[]> {
    return this.prisma.subscription.findMany({
      where: {
        status: 'trialing',
        trialEndsAt: { lt: now },
      },
    });
  }

  // ─── Invoices ──────────────────────────────────────────────────

  async listInvoices(workspaceId: string): Promise<Invoice[]> {
    return this.prisma.invoice.findMany({
      where: { workspaceId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async upsertInvoice(data: Prisma.InvoiceUncheckedCreateInput): Promise<Invoice> {
    const update: Prisma.InvoiceUncheckedUpdateInput = {
      amountCents: data.amountCents,
      status: data.status,
    };
    if (data.hostedInvoiceUrl !== undefined) {
      update.hostedInvoiceUrl = data.hostedInvoiceUrl;
    }
    return this.prisma.invoice.upsert({
      where: { stripeInvoiceId: data.stripeInvoiceId },
      create: data,
      update,
    });
  }
}
