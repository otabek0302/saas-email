'use client';

import { Building2 } from 'lucide-react';
import { WorkspacesTable } from '@/features/admin/components/WorkspacesTable';

/**
 * /admin/workspaces — TR-SCR-38 (TASK-113).
 *
 * Workspaces table with plan / status filters and pagination.
 */
export default function AdminWorkspacesListPage() {
  return (
    <main className="container mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 lg:px-8">
      <header className="space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
          /admin · workspaces
        </p>
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
          <Building2 className="h-6 w-6 text-primary" />
          Workspaces
        </h1>
        <p className="text-sm text-muted-foreground">
          Filter by plan, seat count, and status. Click into a workspace
          for detailed metrics.
        </p>
      </header>

      <WorkspacesTable />
    </main>
  );
}
