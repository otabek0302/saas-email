import { ForbiddenException } from '@nestjs/common';
import { AnalyticsController } from '../handlers.js';
import type { AnalyticsService } from '../service.js';

/**
 * S5 ANALYTICS-SERVICE — TASK-112 controller auth tests.
 *
 * Verifies that every admin route refuses non-SUPER_ADMIN callers
 * and returns the canonical `{ success: true, data: ... }` envelope
 * for SUPER_ADMIN. The service layer is mocked — these are pure
 * controller-level assertions, no DB.
 */

type FakeReq = {
  user?: { id: string; platformRole: 'user' | 'super_admin' };
};

function makeServiceMock(): jest.Mocked<AnalyticsService> {
  return {
    getMrrSnapshot: jest.fn().mockResolvedValue({
      mrr: 0,
      arr: 0,
      activeSubscriptions: 0,
      churn30d: 0,
      asOf: new Date('2026-05-01T00:00:00Z'),
    }),
    getTrialFunnel: jest.fn().mockResolvedValue({
      totalSignups: 0,
      trialStarted: 0,
      trialExtendedTo7: 0,
      trialConverted: 0,
      trialExpiredToFree: 0,
    }),
    getSyncHealth: jest.fn().mockResolvedValue([]),
    getLlmCost: jest.fn().mockResolvedValue([]),
    getExports: jest.fn().mockResolvedValue([]),
  } as unknown as jest.Mocked<AnalyticsService>;
}

describe('AnalyticsController — SUPER_ADMIN guard', () => {
  let service: jest.Mocked<AnalyticsService>;
  let controller: AnalyticsController;

  beforeEach(() => {
    service = makeServiceMock();
    controller = new AnalyticsController(service);
  });

  describe('rejects non-super_admin callers', () => {
    const cases: Array<{
      name: string;
      req: FakeReq;
    }> = [
      { name: 'unauthenticated', req: {} },
      {
        name: 'regular user',
        req: { user: { id: 'u1', platformRole: 'user' } },
      },
    ];

    for (const c of cases) {
      it(`mrr — ${c.name}`, async () => {
        await expect(controller.mrr(c.req as never)).rejects.toBeInstanceOf(ForbiddenException);
        expect(service.getMrrSnapshot).not.toHaveBeenCalled();
      });

      it(`trial-funnel — ${c.name}`, async () => {
        await expect(
          controller.trialFunnel(c.req as never, '30'),
        ).rejects.toBeInstanceOf(ForbiddenException);
        expect(service.getTrialFunnel).not.toHaveBeenCalled();
      });

      it(`sync-health — ${c.name}`, async () => {
        await expect(
          controller.syncHealth(c.req as never, '100'),
        ).rejects.toBeInstanceOf(ForbiddenException);
        expect(service.getSyncHealth).not.toHaveBeenCalled();
      });

      it(`llm-cost — ${c.name}`, async () => {
        await expect(
          controller.llmCost(c.req as never, '30'),
        ).rejects.toBeInstanceOf(ForbiddenException);
        expect(service.getLlmCost).not.toHaveBeenCalled();
      });

      it(`exports — ${c.name}`, async () => {
        await expect(
          controller.exports(c.req as never, '30'),
        ).rejects.toBeInstanceOf(ForbiddenException);
        expect(service.getExports).not.toHaveBeenCalled();
      });
    }
  });

  describe('allows super_admin and returns the success envelope', () => {
    const req: FakeReq = {
      user: { id: 'sa-1', platformRole: 'super_admin' },
    };

    it('mrr', async () => {
      const result = await controller.mrr(req as never);
      expect(result).toEqual({
        success: true,
        data: expect.objectContaining({ mrr: 0, arr: 0 }),
      });
      expect(service.getMrrSnapshot).toHaveBeenCalledTimes(1);
    });

    it('trial-funnel — clamps + forwards windowDays', async () => {
      const result = await controller.trialFunnel(req as never, '30');
      expect(result.success).toBe(true);
      expect(service.getTrialFunnel).toHaveBeenCalledWith(30);
    });

    it('trial-funnel — defaults windowDays to 30 when missing', async () => {
      await controller.trialFunnel(req as never);
      expect(service.getTrialFunnel).toHaveBeenCalledWith(30);
    });

    it('trial-funnel — clamps windowDays to 1..365', async () => {
      await controller.trialFunnel(req as never, '99999');
      expect(service.getTrialFunnel).toHaveBeenCalledWith(365);
    });

    it('sync-health — clamps limit to 1..500', async () => {
      await controller.syncHealth(req as never, '0');
      expect(service.getSyncHealth).toHaveBeenCalledWith(1);
    });

    it('llm-cost — defaults days to 30', async () => {
      const result = await controller.llmCost(req as never);
      expect(result.success).toBe(true);
      expect(service.getLlmCost).toHaveBeenCalledWith(30);
    });

    it('exports — returns the success envelope', async () => {
      const result = await controller.exports(req as never, '7');
      expect(result).toEqual({ success: true, data: [] });
      expect(service.getExports).toHaveBeenCalledWith(7);
    });
  });
});
