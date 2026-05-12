import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { AuditPort } from '@promptlab/ports/audit.js';
import type { IdentityPort, IdentityUser } from '@promptlab/ports/identity.js';
import type { WorkspacePort } from '@promptlab/ports/workspace.js';
import type { PaymentPort } from '@promptlab/ports/payment.js';
import { AdminService } from './service.js';
import { BillingOpsService } from './billing-ops.service.js';
import { ADMIN_EVENTS, REFUND_SUPER_ADMIN_THRESHOLD_CENTS } from './events.js';

// ─── helpers ────────────────────────────────────────────────────

function makeIdentity(overrides: Partial<IdentityUser> = {}): IdentityUser {
  return {
    id: 'user-1',
    email: 'a@example.com',
    role: 'USER',
    status: 'active',
    emailVerifiedAt: new Date(),
    language: 'en',
    twoFactorEnabled: false,
    ...overrides,
  };
}

function makePrismaMock() {
  return {
    user: {
      findMany: jest.fn().mockResolvedValue([]),
      update: jest.fn().mockResolvedValue({ id: 'user-1', status: 'suspended' }),
    },
    session: {
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
    workspace: {
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn().mockResolvedValue({ plan: 'pro', deletedAt: null }),
    },
    subscription: {
      update: jest.fn().mockResolvedValue({ id: 'sub-1' }),
    },
    invoice: {
      findUnique: jest.fn().mockResolvedValue(null),
    },
    emailAccount: {
      groupBy: jest.fn().mockResolvedValue([]),
      findMany: jest.fn().mockResolvedValue([]),
    },
    syncJob: {
      groupBy: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn().mockResolvedValue(null),
    },
  };
}

function makeAudit(): jest.Mocked<AuditPort> {
  return { write: jest.fn().mockResolvedValue({ id: 'audit-1' }) };
}

function makeIdentityPort(user: IdentityUser | null): jest.Mocked<IdentityPort> {
  return {
    getUser: jest.fn().mockResolvedValue(user),
    getUserByEmail: jest.fn().mockResolvedValue(user),
    exists: jest.fn().mockResolvedValue(user !== null),
  };
}

function makeWorkspace(): jest.Mocked<WorkspacePort> {
  return {
    getWorkspace: jest.fn().mockResolvedValue({
      id: 'ws-1',
      slug: 'ws-1',
      name: 'WS',
      ownerUserId: 'user-1',
      autoConfirmThreshold: 0.9,
      llmProvider: 'openai-gpt4o-mini',
    }),
    getBySlug: jest.fn(),
    checkMembership: jest.fn(),
    countActiveSeats: jest.fn().mockResolvedValue(3),
  };
}

function makePaymentPort(plan: 'free' | 'pro' | 'enterprise' = 'pro'): jest.Mocked<PaymentPort> {
  return {
    getSubscription: jest.fn().mockResolvedValue({
      id: 'sub-1',
      workspaceId: 'ws-1',
      plan,
      status: 'active',
      seatCount: 3,
      trialEndsAt: null,
      trialExtensionUsed: false,
      currentPeriodEnd: null,
    }),
    extendTrialOnFirstConnect: jest.fn(),
    updateSeatCount: jest.fn(),
  };
}

// ─── AdminService ────────────────────────────────────────────────

describe('AdminService', () => {
  let prisma: ReturnType<typeof makePrismaMock>;
  let events: EventEmitter2;
  let audit: jest.Mocked<AuditPort>;
  let identity: jest.Mocked<IdentityPort>;
  let workspace: jest.Mocked<WorkspacePort>;
  let service: AdminService;

  beforeEach(() => {
    prisma = makePrismaMock();
    events = new EventEmitter2();
    jest.spyOn(events, 'emit');
    audit = makeAudit();
    identity = makeIdentityPort(makeIdentity());
    workspace = makeWorkspace();
    service = new AdminService(
      prisma as never,
      events,
      identity,
      workspace,
      audit,
    );
  });

  it('suspends a user, revokes sessions, audits, and emits an event', async () => {
    const result = await service.suspendUser({
      targetUserId: 'user-1',
      actorUserId: 'admin-1',
      reason: 'abuse',
      ip: '1.2.3.4',
      userAgent: 'jest',
    });
    expect(result).toEqual({ id: 'user-1', status: 'suspended' });
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: { status: 'suspended' },
    });
    expect(prisma.session.updateMany).toHaveBeenCalledTimes(1);
    expect(audit.write).toHaveBeenCalledWith(
      expect.objectContaining({
        action: ADMIN_EVENTS.USER_SUSPENDED,
        actorId: 'admin-1',
        targetId: 'user-1',
      }),
    );
    expect(events.emit).toHaveBeenCalledWith(
      ADMIN_EVENTS.USER_SUSPENDED,
      expect.objectContaining({ targetUserId: 'user-1' }),
    );
  });

  it('refuses to suspend a SUPER_ADMIN by anyone else', async () => {
    identity.getUser.mockResolvedValueOnce(makeIdentity({ id: 'sa-1', role: 'SUPER_ADMIN' }));
    await expect(
      service.suspendUser({
        targetUserId: 'sa-1',
        actorUserId: 'admin-1',
        reason: null,
        ip: null,
        userAgent: null,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('throws NotFound when suspending missing user', async () => {
    identity.getUser.mockResolvedValueOnce(null);
    await expect(
      service.suspendUser({
        targetUserId: 'ghost',
        actorUserId: 'admin-1',
        reason: null,
        ip: null,
        userAgent: null,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('deleteUser requires SUPER_ADMIN role + 2FA', async () => {
    await expect(
      service.deleteUser({
        targetUserId: 'user-1',
        actorUserId: 'admin-1',
        actorRole: 'ADMIN',
        twoFactorVerified: true,
        ip: null,
        userAgent: null,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);

    await expect(
      service.deleteUser({
        targetUserId: 'user-1',
        actorUserId: 'sa-1',
        actorRole: 'SUPER_ADMIN',
        twoFactorVerified: false,
        ip: null,
        userAgent: null,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('deleteUser writes a tombstone audit row', async () => {
    await service.deleteUser({
      targetUserId: 'user-1',
      actorUserId: 'sa-1',
      actorRole: 'SUPER_ADMIN',
      twoFactorVerified: true,
      ip: null,
      userAgent: null,
    });
    const call = audit.write.mock.calls.find((c) => c[0].action === ADMIN_EVENTS.USER_DELETED);
    expect(call).toBeDefined();
    expect(call?.[0].retainUntil).toBeNull();
  });

  it('getWorkspaceSummary writes an inspection audit row', async () => {
    await service.getWorkspaceSummary({
      workspaceId: 'ws-1',
      actorUserId: 'admin-1',
      ip: null,
      userAgent: null,
    });
    expect(audit.write).toHaveBeenCalledWith(
      expect.objectContaining({
        action: ADMIN_EVENTS.WORKSPACE_INSPECTED,
        targetId: 'ws-1',
      }),
    );
  });
});

// ─── BillingOpsService ───────────────────────────────────────────

describe('BillingOpsService', () => {
  let prisma: ReturnType<typeof makePrismaMock>;
  let events: EventEmitter2;
  let audit: jest.Mocked<AuditPort>;
  let payment: jest.Mocked<PaymentPort>;
  let service: BillingOpsService;

  beforeEach(() => {
    prisma = makePrismaMock();
    events = new EventEmitter2();
    jest.spyOn(events, 'emit');
    audit = makeAudit();
    payment = makePaymentPort('pro');
    service = new BillingOpsService(prisma as never, events, payment, audit);
  });

  it('rejects refund without 2FA', async () => {
    await expect(
      service.issueRefund({
        workspaceId: 'ws-1',
        actorUserId: 'admin-1',
        actorRole: 'ADMIN',
        amountCents: 1_00,
        currency: 'eur',
        invoiceId: null,
        reason: 'duplicate charge',
        superAdminApprovalToken: null,
        twoFactorVerified: false,
        ip: null,
        userAgent: null,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('allows ADMIN to refund <= €500', async () => {
    const r = await service.issueRefund({
      workspaceId: 'ws-1',
      actorUserId: 'admin-1',
      actorRole: 'ADMIN',
      amountCents: REFUND_SUPER_ADMIN_THRESHOLD_CENTS,
      currency: 'eur',
      invoiceId: null,
      reason: 'goodwill credit',
      superAdminApprovalToken: null,
      twoFactorVerified: true,
      ip: null,
      userAgent: null,
    });
    expect(r.requiredSuperAdmin).toBe(false);
    expect(audit.write).toHaveBeenCalledWith(
      expect.objectContaining({ action: ADMIN_EVENTS.BILLING_REFUND_ISSUED }),
    );
    expect(events.emit).toHaveBeenCalledWith(
      ADMIN_EVENTS.BILLING_REFUND_ISSUED,
      expect.objectContaining({ amountCents: REFUND_SUPER_ADMIN_THRESHOLD_CENTS }),
    );
  });

  it('blocks ADMIN refund > €500 (requires SUPER_ADMIN)', async () => {
    await expect(
      service.issueRefund({
        workspaceId: 'ws-1',
        actorUserId: 'admin-1',
        actorRole: 'ADMIN',
        amountCents: REFUND_SUPER_ADMIN_THRESHOLD_CENTS + 1,
        currency: 'eur',
        invoiceId: null,
        reason: 'large refund',
        superAdminApprovalToken: null,
        twoFactorVerified: true,
        ip: null,
        userAgent: null,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('blocks SUPER_ADMIN refund > €500 without approval token', async () => {
    await expect(
      service.issueRefund({
        workspaceId: 'ws-1',
        actorUserId: 'sa-1',
        actorRole: 'SUPER_ADMIN',
        amountCents: REFUND_SUPER_ADMIN_THRESHOLD_CENTS + 1,
        currency: 'eur',
        invoiceId: null,
        reason: 'large refund',
        superAdminApprovalToken: null,
        twoFactorVerified: true,
        ip: null,
        userAgent: null,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('allows SUPER_ADMIN refund > €500 with approval token', async () => {
    const r = await service.issueRefund({
      workspaceId: 'ws-1',
      actorUserId: 'sa-1',
      actorRole: 'SUPER_ADMIN',
      amountCents: REFUND_SUPER_ADMIN_THRESHOLD_CENTS + 50_00,
      currency: 'eur',
      invoiceId: null,
      reason: 'enterprise dispute resolution',
      superAdminApprovalToken: 'approval-ticket-abc123',
      twoFactorVerified: true,
      ip: null,
      userAgent: null,
    });
    expect(r.requiredSuperAdmin).toBe(true);
    expect(r.stripeRefundId).toMatch(/^re_stub_/);
  });

  it('forcePlan refuses when 2FA missing', async () => {
    await expect(
      service.forcePlan({
        workspaceId: 'ws-1',
        actorUserId: 'admin-1',
        actorRole: 'ADMIN',
        newPlan: 'free',
        reason: 'fraud',
        twoFactorVerified: false,
        ip: null,
        userAgent: null,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('forcePlan rejects no-op transitions', async () => {
    payment.getSubscription.mockResolvedValueOnce({
      id: 'sub-1',
      workspaceId: 'ws-1',
      plan: 'pro',
      status: 'active',
      seatCount: 1,
      trialEndsAt: null,
      trialExtensionUsed: false,
      currentPeriodEnd: null,
    });
    await expect(
      service.forcePlan({
        workspaceId: 'ws-1',
        actorUserId: 'admin-1',
        actorRole: 'ADMIN',
        newPlan: 'pro',
        reason: 'redundant',
        twoFactorVerified: true,
        ip: null,
        userAgent: null,
      }),
    ).rejects.toBeInstanceOf(Error);
  });

  it('forcePlan persists, audits, and emits on valid transition', async () => {
    const r = await service.forcePlan({
      workspaceId: 'ws-1',
      actorUserId: 'admin-1',
      actorRole: 'ADMIN',
      newPlan: 'free',
      reason: 'downgrade per support',
      twoFactorVerified: true,
      ip: null,
      userAgent: null,
    });
    expect(r).toEqual({ workspaceId: 'ws-1', fromPlan: 'pro', toPlan: 'free' });
    expect(prisma.subscription.update).toHaveBeenCalled();
    expect(audit.write).toHaveBeenCalledWith(
      expect.objectContaining({ action: ADMIN_EVENTS.BILLING_PLAN_FORCED }),
    );
  });
});
