'use client';

import * as React from 'react';
import { AuditFilterBar } from '@/features/audit/components/AuditFilterBar';
import { AuditTable } from '@/features/audit/components/AuditTable';
import { AuditEntryDetail } from '@/features/audit/components/AuditEntryDetail';
import type { AuditFilters } from '@/features/audit/api/client';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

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
    <main className="flex w-full max-w-6xl flex-col gap-6 px-6 py-6 lg:px-10">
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

      <AuditTable
        scope="workspace"
        filters={filters}
        onFiltersChange={setFilters}
        selectedId={selectedId}
        onSelect={setSelectedId}
      />

      <Dialog
        open={selectedId !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedId(null);
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Audit entry</DialogTitle>
          </DialogHeader>
          <div className="max-h-[70vh] overflow-y-auto">
            <AuditEntryDetail entryId={selectedId} />
          </div>
        </DialogContent>
      </Dialog>
    </main>
  );
}
