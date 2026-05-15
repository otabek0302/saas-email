'use client';

/**
 * InboxExtractedView — top-level client component for /inbox/extracted.
 *
 * Composes filters, selection, bulk toolbar, the 14-column table,
 * live WS updates, and the side-panel detail Sheet. Owns selection
 * state (rows are addressed by id).
 */
import { useCallback, useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useExtractedRecords } from '../hooks/use-extracted-records';
import { useLiveRecords } from '../hooks/use-live-records';
import { useSidePanel } from '../hooks/use-side-panel';
import { bulkAction } from '../api/client';
import type { BulkAction } from '../types';
import { ExtractedTable } from './ExtractedTable';
import { FilterBar } from './FilterBar';
import { FilterChips } from './FilterChips';
import { BulkToolbar } from './BulkToolbar';
import { EmptyState } from './EmptyState';
import { LiveToast } from './LiveToast';
import { RecordDetailSheet } from './RecordDetailSheet';

interface InboxExtractedViewProps {
  restrictToConfirmed: boolean;
}

export function InboxExtractedView({
  restrictToConfirmed,
}: InboxExtractedViewProps) {
  const qc = useQueryClient();
  const {
    records,
    total,
    page,
    limit,
    filters,
    isLoading,
    setFilters,
    resetFilters,
  } = useExtractedRecords({ restrictToConfirmed });

  const totalPages = Math.max(1, Math.ceil(total / Math.max(1, limit)));
  const goToPage = useCallback(
    (next: number) => {
      const clamped = Math.min(Math.max(1, next), totalPages);
      setFilters({ page: clamped });
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [setFilters, totalPages],
  );

  const { flashIds, clearFlash, lastReceivedId } = useLiveRecords();
  const { selectedId, open: openPanel, close: closePanel } = useSidePanel();

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());

  const bulkMutation = useMutation({
    mutationFn: ({ ids, action }: { ids: string[]; action: BulkAction }) =>
      bulkAction(ids, action),
    onSuccess: (_, variables) => {
      toast.success(
        `${variables.action === 'confirm' ? 'Confirmed' : variables.action === 'reject' ? 'Rejected' : 'Re-parsed'} ${variables.ids.length} record${variables.ids.length === 1 ? '' : 's'}`,
      );
      setSelectedIds(new Set());
      qc.invalidateQueries({ queryKey: ['inbox', 'extracted'] });
    },
    onError: (e) => toast.error(`Bulk action failed: ${String(e)}`),
  });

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
      const allOnPage = records.every((r) => prev.has(r.id));
      if (allOnPage) return new Set();
      return new Set(records.map((r) => r.id));
    });
  }, [records]);

  const runBulk = useCallback(
    (action: BulkAction) => {
      const ids = Array.from(selectedIds);
      if (!ids.length) return;
      bulkMutation.mutate({ ids, action });
    },
    [bulkMutation, selectedIds],
  );

  const view = useMemo(() => {
    if (isLoading && records.length === 0) {
      return null; // table renders its own skeleton
    }
    if (records.length === 0) {
      const anyFilter =
        !!filters.supplier ||
        !!filters.status?.length ||
        !!filters.date_from ||
        !!filters.date_to ||
        filters.confidence_min != null ||
        filters.confidence_max != null;
      if (anyFilter) {
        return <EmptyState variant="filtered" onClearFilters={resetFilters} />;
      }
      // No filters + no records → assume not-yet-connected; TODO(api-handoff):
      // hit /v1/accounts to disambiguate "no-mailbox" vs "no-records".
      return <EmptyState variant="no-mailbox" />;
    }
    return null;
  }, [isLoading, records, filters, resetFilters]);

  return (
    <div className="flex w-full flex-col gap-5 px-6 py-6 lg:px-10">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Extracted records
          </h1>
          <p className="text-sm text-muted-foreground">
            Every supplier email parsed into 14 procurement fields. Review,
            confirm, and export.
          </p>
        </div>
      </header>

      <FilterBar
        filters={filters}
        onChange={setFilters}
        onReset={resetFilters}
        hideStatusFilter={restrictToConfirmed}
        resultCount={total}
      />
      <FilterChips filters={filters} onChange={setFilters} />

      <BulkToolbar
        selectedCount={selectedIds.size}
        onAction={runBulk}
        onClear={() => setSelectedIds(new Set())}
        pending={
          bulkMutation.isPending && bulkMutation.variables
            ? bulkMutation.variables.action
            : null
        }
      />

      {view ?? (
        <>
          <ExtractedTable
            records={records}
            selectedIds={selectedIds}
            flashIds={flashIds}
            isLoading={isLoading}
            onToggleSelect={toggleSelect}
            onToggleSelectAll={toggleSelectAll}
            onOpenRow={openPanel}
            onClearFlash={clearFlash}
          />
          {total > limit ? (
            <nav
              aria-label="Records pagination"
              className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3 text-sm text-muted-foreground"
            >
              <span>
                Showing{' '}
                <span className="font-medium text-foreground">
                  {(page - 1) * limit + 1}
                </span>
                –
                <span className="font-medium text-foreground">
                  {Math.min(page * limit, total)}
                </span>{' '}
                of{' '}
                <span className="font-medium text-foreground">
                  {total.toLocaleString()}
                </span>{' '}
                records
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="inline-flex h-8 items-center rounded-md border border-input bg-background px-3 text-sm font-medium text-foreground hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed"
                  onClick={() => goToPage(page - 1)}
                  disabled={page <= 1}
                  aria-label="Previous page"
                >
                  ← Previous
                </button>
                <span className="font-mono text-xs">
                  Page {page} / {totalPages}
                </span>
                <button
                  type="button"
                  className="inline-flex h-8 items-center rounded-md border border-input bg-background px-3 text-sm font-medium text-foreground hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed"
                  onClick={() => goToPage(page + 1)}
                  disabled={page >= totalPages}
                  aria-label="Next page"
                >
                  Next →
                </button>
              </div>
            </nav>
          ) : null}
        </>
      )}

      <RecordDetailSheet recordId={selectedId} onClose={closePanel} />
      <LiveToast
        lastReceivedId={lastReceivedId}
        onJumpToTop={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      />
    </div>
  );
}
