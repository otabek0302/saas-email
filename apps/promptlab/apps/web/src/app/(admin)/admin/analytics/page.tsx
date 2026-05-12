'use client';

import { BarChart3 } from 'lucide-react';
import { AnalyticsCharts } from '@/features/admin/components/AnalyticsCharts';

/**
 * /admin/analytics — TR-SCR-43 (TASK-113).
 *
 * SUPER_ADMIN-only view. Materialized-view-backed analytics (TASK-112):
 *   - 90-day MRR line (total / new / churned)
 *   - Plan-mix donut
 *   - Trial conversion funnel (3-day vs 7-day)
 *   - LLM cost by workspace (horizontal bar)
 *
 * If a non-super-admin lands here, the API returns 403 and the page
 * shows the empty-state from `AnalyticsCharts`. RBAC is enforced by
 * `apps/web/src/middleware.ts`.
 */
export default function AdminAnalyticsPage() {
  return (
    <main className="container mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 lg:px-8">
      <header className="space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
          /admin · analytics · super-admin only
        </p>
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
          <BarChart3 className="h-6 w-6 text-primary" />
          Analytics
        </h1>
        <p className="text-sm text-muted-foreground">
          Cohort-level metrics. Refreshed every 5 minutes from materialized views.
        </p>
      </header>

      <AnalyticsCharts />
    </main>
  );
}
