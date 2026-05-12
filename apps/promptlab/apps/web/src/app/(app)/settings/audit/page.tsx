'use client';

import * as React from 'react';
import { AuditFilterBar } from '@/features/audit/components/AuditFilterBar';
import { AuditTable } from '@/features/audit/components/AuditTable';
import { AuditEntryDetail } from '@/features/audit/components/AuditEntryDetail';
import type { AuditFilters } from '@/features/audit/api/client';

/**
 * /settings/audit — Workspace Audit page (TR-SCR-28, TASK-051).
 *
 * Workspace-scoped audit: every action by every member of the current
 * workspace. Restricted to OWNER + ADMIN roles (RBAC enforced by
 * `apps/web/src/middleware.ts` + the API endpoint TASK-050 ownership).
 *
 * No CSV export here — bulk workspace export is a GDPR Article 20 surface
 * owned by TASK-052 and requires an Owner-level approval flow that lives
 * on a different page.
 */
export default function WorkspaceAuditPage() {
  const [filters, setFilters] = React.useState<AuditFilters>({
    page: 0,
    pageSize: 50,
  });
  const [selectedId, setSelectedId] = React.useState<string | null>(null);

  return (
    <main className="container mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 lg:px-8">
      <header className="space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
          /settings · workspace · audit
        </p>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Workspace audit log
        </h1>
        <p className="text-sm text-muted-foreground">
          All actions across this workspace. Visible to owners and admins.
          Records are tamper-evident and retained for 7 years.
        </p>
      </header>

      <AuditFilterBar value={filters} onChange={setFilters} showActorFilter />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_360px]">
        <AuditTable
          scope="workspace"
          filters={filters}
          onFiltersChange={setFilters}
          selectedId={selectedId}
          onSelect={setSelectedId}
        />
        <aside className="h-[640px] overflow-hidden rounded-lg border bg-card">
          <AuditEntryDetail entryId={selectedId} />
        </aside>
      </div>
    </main>
  );
}
