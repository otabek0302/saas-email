import { randomUUID } from 'node:crypto';
import { AnalyticsRepository, type TrialFunnelRow } from '../repository.js';
import { PrismaService } from '../../../database/prisma.service.js';

/**
 * S5 ANALYTICS-SERVICE — TASK-112 repository integration test.
 *
 * Drives the full fact-table → materialized-view pipeline against a
 * live Postgres. Requires migration 00005_analytics_materialized_views
 * to have been applied (the same MVs are exercised here).
 *
 * Skipped automatically when `DATABASE_URL` is not set — keeps the
 * default unit-test run hermetic. Run via:
 *
 *   DATABASE_URL=postgres://... npm test -w apps/api -- repository.spec
 */

const HAS_DB = Boolean(process.env.DATABASE_URL);
// `describe.skip` keeps Jest's expectations green when no DB is wired.
const describeMaybe = HAS_DB ? describe : describe.skip;

describeMaybe('AnalyticsRepository — trial funnel MV refresh (integration)', () => {
  let prisma: PrismaService;
  let repo: AnalyticsRepository;

  // Stable workspace id so we can clean up only our own rows.
  const workspaceId = randomUUID();
  const userIds = [randomUUID(), randomUUID()];

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();
    repo = new AnalyticsRepository(prisma);
  });

  afterAll(async () => {
    // Best-effort cleanup of the rows this test inserted.
    await prisma.$executeRawUnsafe(
      `DELETE FROM analytics_signup_facts WHERE user_id = ANY($1::uuid[])`,
      userIds,
    );
    await prisma.$executeRawUnsafe(
      `DELETE FROM analytics_subscription_facts WHERE workspace_id = $1`,
      workspaceId,
    );
    // Refresh views so the deleted fixture data does not leak into the
    // next consumer of these MVs.
    await repo.refreshAll().catch(() => undefined);
    await prisma.$disconnect();
  });

  it('aggregates signup + subscription facts into mv_trial_funnel', async () => {
    const now = new Date();

    // 2 signups → contributes to total_signups
    await repo.writeSignupFact({ userId: userIds[0], occurredAt: now, verified: false });
    await repo.writeSignupFact({ userId: userIds[1], occurredAt: now, verified: true });

    // 1 trial_started + 1 converted (upgraded). These mirror sinks.ts —
    // the action column carries the EVENT_NAMES string.
    await repo.writeSubscriptionFact({
      workspaceId,
      action: 'subscription.trial.started',
      occurredAt: now,
      mrrDeltaCents: 0,
    });
    await repo.writeSubscriptionFact({
      workspaceId,
      action: 'subscription.upgraded',
      occurredAt: now,
      mrrDeltaCents: 1900,
    });

    const results = await repo.refreshAll();
    for (const r of results) {
      // We tolerate transient failures of OTHER MVs (e.g. mv_sync_health
      // may have inputs from parallel tests) but the funnel must refresh.
      if (r.view === 'mv_trial_funnel' && !r.ok) {
        throw new Error(`mv_trial_funnel refresh failed: ${r.error}`);
      }
    }

    const row = (await repo.getTrialFunnel(30)) as TrialFunnelRow | null;
    expect(row).not.toBeNull();
    // The fact table is process-wide, so other concurrent tests could
    // bump these counts. Assert "at least our contribution".
    expect(Number(row!.total_signups)).toBeGreaterThanOrEqual(2);
    expect(Number(row!.trial_started)).toBeGreaterThanOrEqual(1);
    expect(Number(row!.trial_converted)).toBeGreaterThanOrEqual(1);
  });
});
