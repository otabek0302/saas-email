'use client';

import { Flag } from 'lucide-react';
import { FeatureFlagTable } from '@/features/admin/components/FeatureFlagTable';

/**
 * /admin/feature-flags — TR-SCR-44 (TASK-113).
 *
 * CRUD over feature flags, scoped by global / plan / workspace / user.
 * Toggle takes effect within 60s (server-side cache TTL).
 */
export default function AdminFeatureFlagsPage() {
  return (
    <main className="container mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 lg:px-8">
      <header className="space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
          /admin · feature flags
        </p>
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
          <Flag className="h-6 w-6 text-primary" />
          Feature flags
        </h1>
        <p className="text-sm text-muted-foreground">
          Scoped rollouts. Toggling a flag emits an audit entry tagged
          <code className="ml-1 rounded bg-muted px-1">admin.feature_flag.toggled</code> and propagates within 60s.
        </p>
      </header>

      <FeatureFlagTable />
    </main>
  );
}
