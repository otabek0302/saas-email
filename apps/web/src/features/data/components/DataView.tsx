'use client';

/**
 * DataView — top-level client component for /data.
 *
 * Composes filter bar, table, selection, side panel, and the
 * "Export selected" CTA. Selection lives here; URL search params own
 * the filter state via useData().
 */
import { useCallback, useMemo, useState } from 'react';
import Link from 'next/link';
import { Download, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useData } from '../hooks/use-data';
import { DataFilterBar } from './DataFilterBar';
import { DataTable } from './DataTable';
import { DataRowDetail } from './DataRowDetail';
import { EmptyDataState } from './EmptyDataState';

export function DataView() {
  const {
    records,
    total,
    filters,
    isLoading,
    setFilters,
    resetFilters,
  } = useData();

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [openRecordId, setOpenRecordId] = useState<string | null>(null);

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const toggleSelectAll = useCallback(() => {
    setSelectedIds((prev) => {
      const allOnPage =
        records.length > 0 && records.every((r) => prev.has(r.id));
      if (allOnPage) return new Set();
      return new Set(records.map((r) => r.id));
    });
  }, [records]);

  const exportHref = useMemo(() => {
    if (selectedIds.size === 0) return '#';
    const ids = Array.from(selectedIds).join(',');
    return `/exports/new?ids=${encodeURIComponent(ids)}`;
  }, [selectedIds]);

  const view = useMemo(() => {
    if (isLoading && records.length === 0) return null;
    if (records.length === 0) {
      const anyFilter =
        !!filters.q ||
        !!filters.sender ||
        !!filters.type?.length ||
        !!filters.date_from ||
        !!filters.date_to ||
        filters.amount_min != null ||
        filters.amount_max != null ||
        !!filters.tags?.length;
      return (
        <EmptyDataState
          variant={anyFilter ? 'filtered' : 'no-mailbox'}
          onClearFilters={anyFilter ? resetFilters : undefined}
        />
      );
    }
    return null;
  }, [filters, isLoading, records, resetFilters]);

  return (
    <div className="flex w-full flex-col gap-5 px-6 py-6 lg:px-10">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Data
          </h1>
          <p className="text-sm text-muted-foreground">
            Every contact, invoice, and attachment parsed from your mailbox —
            searchable, taggable, exportable.
          </p>
        </div>
      </header>

      <DataFilterBar
        filters={filters}
        onChange={setFilters}
        onReset={resetFilters}
        resultCount={total}
      />

      {selectedIds.size > 0 && (
        <div
          role="region"
          aria-label="Bulk actions"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/40 bg-primary/5 px-4 py-2 text-sm"
        >
          <span className="text-foreground">
            <strong>{selectedIds.size}</strong>{' '}
            {selectedIds.size === 1 ? 'record' : 'records'} selected
          </span>
          <div className="flex items-center gap-2">
            <Button asChild size="sm">
              <Link href={exportHref}>
                <Download className="mr-2 h-3.5 w-3.5" aria-hidden />
                Export selected
              </Link>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setSelectedIds(new Set())}
            >
              <X className="mr-2 h-3.5 w-3.5" aria-hidden />
              Clear
            </Button>
          </div>
        </div>
      )}

      {view ?? (
        <DataTable
          records={records}
          selectedIds={selectedIds}
          isLoading={isLoading}
          onToggleSelect={toggleSelect}
          onToggleSelectAll={toggleSelectAll}
          onOpenRow={setOpenRecordId}
        />
      )}

      <DataRowDetail
        recordId={openRecordId}
        onClose={() => setOpenRecordId(null)}
      />
    </div>
  );
}
