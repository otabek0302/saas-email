'use client';

/**
 * DataTable — the /data 6-column table.
 *
 * Columns: select | Date | From | Subject | Type | Tags | Actions.
 * Selection lives in the parent (DataView); row click opens the side
 * panel. The Actions column has a per-row "Export" link that pre-seeds
 * `/exports/new?ids=...`.
 */
import Link from 'next/link';
import { ChevronRight, Download, Paperclip } from 'lucide-react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/shared/lib/utils';
import type { DataRecord, DataRecordType } from '../types';
import { TagsCell } from './TagsCell';

interface DataTableProps {
  records: DataRecord[];
  selectedIds: Set<string>;
  isLoading: boolean;
  onToggleSelect: (id: string) => void;
  onToggleSelectAll: () => void;
  onOpenRow: (id: string) => void;
}

const TYPE_LABELS: Record<DataRecordType, string> = {
  contact: 'Contact',
  invoice: 'Invoice',
  attachment: 'Attachment',
  other: 'Other',
};

const TYPE_VARIANTS: Record<DataRecordType, 'default' | 'secondary' | 'outline'> = {
  contact: 'default',
  invoice: 'secondary',
  attachment: 'outline',
  other: 'outline',
};

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function DataTable({
  records,
  selectedIds,
  isLoading,
  onToggleSelect,
  onToggleSelectAll,
  onOpenRow,
}: DataTableProps) {
  const allOnPageSelected =
    records.length > 0 && records.every((r) => selectedIds.has(r.id));

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-10">
              <Checkbox
                aria-label="Select all rows on this page"
                checked={allOnPageSelected}
                onCheckedChange={onToggleSelectAll}
              />
            </TableHead>
            <TableHead className="w-28">Date</TableHead>
            <TableHead className="w-56">From</TableHead>
            <TableHead>Subject</TableHead>
            <TableHead className="w-28">Type</TableHead>
            <TableHead className="w-48">Tags</TableHead>
            <TableHead className="w-28 text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {isLoading && records.length === 0
            ? Array.from({ length: 6 }).map((_, i) => (
                <TableRow key={`skeleton-${i}`}>
                  <TableCell>
                    <Skeleton className="h-4 w-4" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-4 w-20" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-4 w-32" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-4 w-full max-w-xs" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-5 w-16 rounded-full" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-4 w-24" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="ml-auto h-7 w-16" />
                  </TableCell>
                </TableRow>
              ))
            : records.map((r) => {
                const isSelected = selectedIds.has(r.id);
                return (
                  <TableRow
                    key={r.id}
                    data-state={isSelected ? 'selected' : undefined}
                    className={cn(
                      'group cursor-pointer transition-colors',
                      isSelected && 'bg-primary/5',
                    )}
                    onClick={(e) => {
                      // Don't open side panel when clicking interactive children.
                      const target = e.target as HTMLElement;
                      if (
                        target.closest('button, a, input, [role="checkbox"]')
                      ) {
                        return;
                      }
                      onOpenRow(r.id);
                    }}
                  >
                    <TableCell
                      onClick={(e) => e.stopPropagation()}
                      className="align-middle"
                    >
                      <Checkbox
                        aria-label={`Select record ${r.id}`}
                        checked={isSelected}
                        onCheckedChange={() => onToggleSelect(r.id)}
                      />
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {formatDate(r.date_received)}
                    </TableCell>
                    <TableCell className="text-sm">
                      <div className="flex flex-col">
                        <span className="font-medium text-foreground">
                          {r.from_name || r.from_address}
                        </span>
                        {r.from_name && (
                          <span className="truncate text-xs text-muted-foreground">
                            {r.from_address}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="max-w-xs">
                      <div className="flex items-center gap-2">
                        {r.has_attachments && (
                          <Paperclip
                            aria-label="Has attachments"
                            className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
                          />
                        )}
                        <span className="block truncate text-sm text-foreground">
                          {r.subject || '(no subject)'}
                        </span>
                      </div>
                      {r.body_preview && (
                        <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                          {r.body_preview}
                        </span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant={TYPE_VARIANTS[r.type]} className="text-xs">
                        {TYPE_LABELS[r.type]}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <TagsCell tags={r.tags} />
                    </TableCell>
                    <TableCell className="text-right">
                      <div
                        className="flex items-center justify-end gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Button
                          asChild
                          size="sm"
                          variant="ghost"
                          aria-label="Export this record"
                        >
                          <Link
                            href={`/exports/new?ids=${encodeURIComponent(r.id)}`}
                          >
                            <Download className="h-3.5 w-3.5" aria-hidden />
                          </Link>
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label="Open record details"
                          onClick={() => onOpenRow(r.id)}
                        >
                          <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
        </TableBody>
      </Table>
    </div>
  );
}
