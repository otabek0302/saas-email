'use client';

import * as React from 'react';
import { AdminPageHeader } from '@/features/admin/components/admin-page-header';
import { AdminRoleGate } from '@/features/admin/components/role-gate';
import { useAdminPlatformOverview } from '@/features/admin/hooks/use-admin';
import { Skeleton } from '@/components/ui/skeleton';

/**
 * SUPER_ADMIN-only landing — platform-wide configuration snapshot.
 *
 * The outer route group is gated by middleware + the layout's
 * AdminRoleGate (which accepts ADMIN+SUPER_ADMIN). This page also wraps
 * its content in a SUPER_ADMIN-only gate so a regular ADMIN who lands
 * here via a direct link still gets bounced.
 */
export default function SuperAdminLandingPage(): React.JSX.Element {
  return (
    <AdminRoleGate required="SUPER_ADMIN">
      {() => <SuperAdminContent />}
    </AdminRoleGate>
  );
}

function SuperAdminContent(): React.JSX.Element {
  const { data, isLoading, isError } = useAdminPlatformOverview();

  return (
    <section className="mx-auto w-full max-w-5xl">
      <AdminPageHeader
        title="Super admin"
        subtitle="Platform-level configuration, only accessible to SUPER_ADMINs."
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card label="Build version" value={data?.buildVersion} loading={isLoading} />
        <Card label="Environment" value={data?.nodeEnv} loading={isLoading} />
        <Card
          label="Active flags"
          value={data ? String(data.flagCount) : undefined}
          loading={isLoading}
        />
        <Card
          label="Total users"
          value={data ? String(data.kpis.totalUsers) : undefined}
          loading={isLoading}
        />
      </div>

      {isError ? (
        <p
          className="mt-6 rounded-md border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive"
          role="alert"
        >
          Could not load platform overview.
        </p>
      ) : null}

      <div className="mt-8 rounded-md border border-border/60 bg-card/40 p-5 text-sm text-muted-foreground">
        Additional super-admin controls (KMS rotation, backups, system settings)
        live in their own pages — wire them under this route group as they ship.
      </div>
    </section>
  );
}

interface CardProps {
  label: string;
  value: string | undefined;
  loading: boolean;
}

function Card({ label, value, loading }: CardProps) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-border/60 bg-card p-5">
      <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
        {label}
      </span>
      {loading ? (
        <Skeleton className="h-6 w-24" />
      ) : (
        <span className="text-lg font-semibold text-foreground">{value ?? '—'}</span>
      )}
    </div>
  );
}
