'use client';

import * as React from 'react';
import { AdminPageHeader } from '@/features/admin/components/admin-page-header';
import { useAdminKpis } from '@/features/admin/hooks/use-admin';
import { Skeleton } from '@/components/ui/skeleton';

/**
 * Admin landing page — high-level KPI tiles showing user / workspace
 * counts at a glance. Detail screens live under the matching nav
 * entries (Users, Workspaces, Audit, Feature flags).
 */
export default function AdminDashboardPage(): React.JSX.Element {
  const { data, isLoading, isError } = useAdminKpis();

  return (
    <section className="mx-auto w-full max-w-6xl">
      <AdminPageHeader
        title="Platform overview"
        subtitle="Operational health at a glance — drill into any tile from the sidebar."
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <KpiTile
          label="Total users"
          value={data?.totalUsers}
          loading={isLoading}
        />
        <KpiTile label="Active users" value={data?.activeUsers} loading={isLoading} />
        <KpiTile
          label="Suspended"
          value={data?.suspendedUsers}
          loading={isLoading}
          tone="warning"
        />
        <KpiTile
          label="Workspaces"
          value={data?.totalWorkspaces}
          loading={isLoading}
        />
        <KpiTile
          label="Signups (7d)"
          value={data?.recentSignups}
          loading={isLoading}
        />
      </div>

      {isError ? (
        <p
          className="mt-6 rounded-md border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive"
          role="alert"
        >
          Could not load KPI snapshot. Check that the API is reachable.
        </p>
      ) : null}
    </section>
  );
}

interface KpiTileProps {
  label: string;
  value: number | undefined;
  loading: boolean;
  tone?: 'default' | 'warning';
}

function KpiTile({ label, value, loading, tone = 'default' }: KpiTileProps) {
  const accent =
    tone === 'warning'
      ? 'border-amber-500/40 bg-amber-500/5'
      : 'border-border/60 bg-card';
  return (
    <div className={`flex flex-col gap-2 rounded-lg border p-5 ${accent}`}>
      <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
        {label}
      </span>
      {loading ? (
        <Skeleton className="h-7 w-20" />
      ) : (
        <span className="text-2xl font-semibold tabular-nums text-foreground">
          {value ?? 0}
        </span>
      )}
    </div>
  );
}
