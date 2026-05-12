'use client';

/**
 * ExtractedTable — the canonical 14-column grid (TASK-093).
 *
 * Uses semantic <table role="grid"> with explicit per-column header
 * cells (no map-over-config — hard contract). Keyboard navigation is
 * row-level (Up/Down/Home/End) handled here; cell-level nav is
 * intentionally simple because each cell's primary action is "open the
 * side panel" anyway.
 *
 * NOTE: real virtualization (react-window) is a stub for now. The mock
 * page size of 50 is well within DOM-perf budgets. Switch to virtualized
 * rendering before production scale (>500 rows on screen).
 */
import { useEffect, useRef } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { cn } from '@/shared/lib/utils';
import type { ExtractedRecord } from '../types';
import { ExtractedRow } from './ExtractedRow';

interface ExtractedTableProps {
  records: ExtractedRecord[];
  selectedIds: Set<string>;
  flashIds: Set<string>;
  isLoading: boolean;
  onToggleSelect: (id: string) => void;
  onToggleSelectAll: () => void;
  onOpenRow: (id: string) => void;
  onClearFlash: (id: string) => void;
}

const HEADER_BASE =
  'sticky top-0 z-10 bg-card text-left text-xs font-medium uppercase tracking-wider text-muted-foreground';

export function ExtractedTable({
  records,
  selectedIds,
  flashIds,
  isLoading,
  onToggleSelect,
  onToggleSelectAll,
  onOpenRow,
  onClearFlash,
}: ExtractedTableProps) {
  const tbodyRef = useRef<HTMLTableSectionElement>(null);

  // Arrow-key row navigation. WCAG AA grid pattern.
  useEffect(() => {
    const tbody = tbodyRef.current;
    if (!tbody) return;
    function handle(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (!target || target.tagName !== 'TR') return;
      if (!tbody) return;
      const rows = Array.from(tbody.querySelectorAll<HTMLTableRowElement>('tr[tabindex]'));
      const idx = rows.indexOf(target as HTMLTableRowElement);
      if (idx < 0) return;
      let next = idx;
      if (e.key === 'ArrowDown') next = Math.min(rows.length - 1, idx + 1);
      else if (e.key === 'ArrowUp') next = Math.max(0, idx - 1);
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = rows.length - 1;
      else return;
      e.preventDefault();
      rows[next]?.focus();
    }
    tbody.addEventListener('keydown', handle);
    return () => tbody.removeEventListener('keydown', handle);
  }, [records.length]);

  const allSelected =
    records.length > 0 && records.every((r) => selectedIds.has(r.id));
  const someSelected = records.some((r) => selectedIds.has(r.id));

  return (
    <div className="relative overflow-x-auto rounded-lg border border-border bg-card">
      <table
        role="grid"
        aria-rowcount={records.length + 1}
        aria-colcount={15 /* 1 checkbox + 14 canonical */}
        className="min-w-full border-separate border-spacing-0 text-sm"
      >
        <thead>
          <tr role="row" className="border-b border-border">
            <th scope="col" className={cn(HEADER_BASE, 'w-10 px-3 py-2.5')}>
              <Checkbox
                aria-label="Select all rows"
                checked={
                  allSelected
                    ? true
                    : someSelected
                      ? 'indeterminate'
                      : false
                }
                onCheckedChange={onToggleSelectAll}
              />
            </th>
            <th scope="col" className={cn(HEADER_BASE, 'px-3 py-2.5')}>Status</th>
            <th scope="col" className={cn(HEADER_BASE, 'px-3 py-2.5')}>Date received</th>
            <th scope="col" className={cn(HEADER_BASE, 'px-3 py-2.5')}>Supplier</th>
            <th scope="col" className={cn(HEADER_BASE, 'px-3 py-2.5')}>Product / SKU</th>
            <th scope="col" className={cn(HEADER_BASE, 'px-3 py-2.5 text-right')}>Quantity</th>
            <th scope="col" className={cn(HEADER_BASE, 'px-3 py-2.5 text-right')}>Unit price</th>
            <th scope="col" className={cn(HEADER_BASE, 'px-3 py-2.5 text-right')}>Total</th>
            <th scope="col" className={cn(HEADER_BASE, 'px-3 py-2.5')}>Currency</th>
            <th scope="col" className={cn(HEADER_BASE, 'px-3 py-2.5')}>Delivery</th>
            <th scope="col" className={cn(HEADER_BASE, 'px-3 py-2.5')}>Lead time</th>
            <th scope="col" className={cn(HEADER_BASE, 'px-3 py-2.5')}>Payment terms</th>
            <th scope="col" className={cn(HEADER_BASE, 'px-3 py-2.5')}>Method</th>
            <th scope="col" className={cn(HEADER_BASE, 'px-3 py-2.5')}>Attachments</th>
            <th scope="col" className={cn(HEADER_BASE, 'px-3 py-2.5')}>Confidence</th>
          </tr>
        </thead>
        <tbody ref={tbodyRef}>
          {records.map((record, idx) => (
            <ExtractedRow
              key={record.id}
              record={record}
              selected={selectedIds.has(record.id)}
              flashing={flashIds.has(record.id)}
              rowIndex={idx}
              onToggleSelect={onToggleSelect}
              onOpen={onOpenRow}
              onClearFlash={onClearFlash}
            />
          ))}
          {isLoading && records.length === 0 && (
            <tr>
              <td
                colSpan={15}
                role="gridcell"
                className="px-3 py-10 text-center text-sm text-muted-foreground"
              >
                Loading records…
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
