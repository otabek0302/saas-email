'use client';

import * as React from 'react';
import { AdminPageHeader } from '@/features/admin/components/admin-page-header';
import {
  useAdminFeatureFlags,
  useToggleFeatureFlag,
} from '@/features/admin/hooks/use-admin';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Switch } from '@/components/ui/switch';
import { Skeleton } from '@/components/ui/skeleton';

/**
 * Feature flags management — list every flag and toggle its default-
 * enabled value. Per-scope assignments (workspace overrides) are not
 * yet wired into this surface; a follow-up will add them once the
 * scope-selection UX is agreed.
 */
export default function AdminFeatureFlagsPage(): React.JSX.Element {
  const { data, isLoading, isError } = useAdminFeatureFlags();
  const toggle = useToggleFeatureFlag();

  return (
    <section className="mx-auto w-full max-w-4xl">
      <AdminPageHeader
        title="Feature flags"
        subtitle="Default-on/off toggles. Workspace-level overrides live with each workspace."
      />

      <div className="rounded-md border border-border/60">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Key</TableHead>
              <TableHead>Description</TableHead>
              <TableHead className="w-32 text-right">Default</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              Array.from({ length: 4 }).map((_, idx) => (
                <TableRow key={idx}>
                  <TableCell>
                    <Skeleton className="h-4 w-32" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-4 w-64" />
                  </TableCell>
                  <TableCell className="text-right">
                    <Skeleton className="ml-auto h-5 w-10" />
                  </TableCell>
                </TableRow>
              ))
            ) : (data ?? []).length === 0 ? (
              <TableRow>
                <TableCell colSpan={3} className="py-8 text-center text-muted-foreground">
                  No feature flags defined yet.
                </TableCell>
              </TableRow>
            ) : (
              data!.map((flag) => (
                <TableRow key={flag.key}>
                  <TableCell className="font-mono text-xs">{flag.key}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {flag.description ?? '—'}
                  </TableCell>
                  <TableCell className="text-right">
                    <Switch
                      checked={flag.defaultEnabled}
                      disabled={toggle.isPending}
                      onCheckedChange={() => toggle.mutate(flag.key)}
                      aria-label={`Toggle ${flag.key}`}
                    />
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {isError ? (
        <p
          className="mt-6 rounded-md border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive"
          role="alert"
        >
          Could not load feature flags.
        </p>
      ) : null}
    </section>
  );
}
