import { AnalyticsService } from './service.js';
import { AnalyticsRepository } from './repository.js';

describe('AnalyticsService', () => {
  let repo: jest.Mocked<AnalyticsRepository>;
  let service: AnalyticsService;

  beforeEach(() => {
    repo = {
      getMrrSnapshot: jest.fn(),
      getTrialFunnel: jest.fn(),
      getSyncHealth: jest.fn(),
      getLlmCost: jest.fn(),
      getExports: jest.fn(),
    } as unknown as jest.Mocked<AnalyticsRepository>;
    service = new AnalyticsService(repo);
  });

  it('converts MRR cents → dollars', async () => {
    repo.getMrrSnapshot.mockResolvedValueOnce({
      mrr_cents: 1_234_500,
      arr_cents: 14_814_000,
      active_subscriptions: 42,
      churn_30d: 3,
      as_of: new Date('2026-05-01'),
    });
    const result = await service.getMrrSnapshot();
    expect(result.mrr).toBe(12345);
    expect(result.arr).toBe(148140);
    expect(result.activeSubscriptions).toBe(42);
  });

  it('returns zeroed snapshot when view is empty', async () => {
    repo.getMrrSnapshot.mockResolvedValueOnce(null);
    const result = await service.getMrrSnapshot();
    expect(result.mrr).toBe(0);
    expect(result.activeSubscriptions).toBe(0);
  });

  it('maps trial funnel rows', async () => {
    repo.getTrialFunnel.mockResolvedValueOnce({
      total_signups: 100,
      trial_started: 80,
      trial_extended_to_7: 30,
      trial_converted: 20,
      trial_expired_to_free: 50,
    });
    const result = await service.getTrialFunnel(30);
    expect(result.totalSignups).toBe(100);
    expect(result.trialConverted).toBe(20);
  });
});
