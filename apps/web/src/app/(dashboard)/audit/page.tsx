'use client';

import * as React from 'react';
import { Download, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AuditFilterBar } from '@/features/audit/components/AuditFilterBar';
import { AuditTable } from '@/features/audit/components/AuditTable';
import { AuditEntryDetail } from '@/features/audit/components/AuditEntryDetail';
import { useExportSelfAudit } from '@/features/audit/hooks/use-audit';
import type { AuditFilters } from '@/features/audit/api/client';

/**
 * /audit — My Activity page (TR-SCR-24, TASK-051).
 *
 * Self-scoped audit log: every action the current user has performed.
 * Filtered by date range, action type, target type. CSV export button is
 * visible ONLY on this page (per acceptance criteria — the workspace-wide
 * variant cannot bulk-export because that crosses the GDPR portability
 * boundary owned by TASK-052).
 */
export default function SelfAuditPage() {
  const [filters, setFilters] = React.useState<AuditFilters>({
    page: 0,
    pageSize: 50,
  });
  const [selectedId, setSelectedId] = React.useState<string | null>(null);

  const exportMutation = useExportSelfAudit();

  const handleExport = async () => {
    const { jobId } = await exportMutation.mutateAsync(filters);
    if (typeof window !== 'undefined') {
      window.alert(
        `Export queued (job ${jobId}). You'll receive an email with the download link when it's ready.`,
      );
    }
  };

  return (
    <main className="container mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 lg:px-8">
      <header className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
            /audit · self
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            My activity
          </h1>
          <p className="text-sm text-muted-foreground">
            Every action you have performed on PromptLab. Tamper-evident
            (hash-chained) and GDPR-portable.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleExport}
            disabled={exportMutation.isPending}
          >
            {exportMutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            Export CSV
          </Button>
        </div>
      </header>

      <AuditFilterBar
        value={filters}
        onChange={setFilters}
        showActorFilter={false}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_360px]">
        <AuditTable
          scope="self"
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
