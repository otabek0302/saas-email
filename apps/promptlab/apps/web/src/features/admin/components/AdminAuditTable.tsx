'use client';

import * as React from 'react';
import { AuditFilterBar } from '@/features/audit/components/AuditFilterBar';
import { AuditTable } from '@/features/audit/components/AuditTable';
import { AuditEntryDetail } from '@/features/audit/components/AuditEntryDetail';
import type { AuditFilters } from '@/features/audit/api/client';

/**
 * Admin-scoped audit table.
 *
 * Wraps the shared `AuditTable` with `scope="workspace"` but without any
 * workspace filter — admin users see ALL workspace activity globally
 * (RBAC is checked server-side; here we surface a UI hint via the
 * "workspace" filter input that gets passed straight to the API).
 *
 * NOTE: This is the cross-workspace admin variant of the audit table.
 * The "single workspace, owner only" variant is in /settings/audit and
 * lives in TASK-051 (this builder, separate page).
 */
export function AdminAuditTable() {
  const [filters, setFilters] = React.useState<AuditFilters>({
    page: 0,
    pageSize: 100,
  });
  const [selectedId, setSelectedId] = React.useState<string | null>(null);

  return (
    <div className="space-y-4">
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
    </div>
  );
}
