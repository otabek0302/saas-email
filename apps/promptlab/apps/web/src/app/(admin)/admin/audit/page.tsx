'use client';

import { ScrollText } from 'lucide-react';
import { AdminAuditTable } from '@/features/admin/components/AdminAuditTable';

/**
 * /admin/audit — TR-SCR-42 (TASK-113).
 *
 * Cross-workspace, cross-user audit log. ADMIN+ only. Tamper-evident
 * (hash-chained per TASK-050). Filter by actor, action, target, date,
 * workspace.
 */
export default function AdminAuditPage() {
  return (
    <main className="container mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 lg:px-8">
      <header className="space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
          /admin · audit
        </p>
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
          <ScrollText className="h-6 w-6 text-primary" />
          System audit log
        </h1>
        <p className="text-sm text-muted-foreground">
          Tamper-evident chain. Each row links to the prior entry by hash —
          drilling in on the detail panel reveals the chain segment.
        </p>
      </header>

      <AdminAuditTable />
    </main>
  );
}
