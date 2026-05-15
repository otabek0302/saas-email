'use client';

/**
 * FilterBar — supplier search, status multi-select, date range,
 * confidence range. Worker spec §4 mandates URL-persisted filter state
 * (deep-linkable). Owned by useExtractedRecords; this component is the
 * presentational shell.
 *
 * Member-role users have status filter hidden (caller passes
 * `hideStatusFilter` because backend enforces confirmed-only).
 */
import { useState } from 'react';
import { Search, X } from 'lucide-react';
import type { RecordStatus } from '@promptlab/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { cn } from '@/shared/lib/utils';
import type { ExtractedFilters } from '../types';

interface FilterBarProps {
  filters: ExtractedFilters;
  onChange: (next: Partial<ExtractedFilters>) => void;
  onReset: () => void;
  hideStatusFilter?: boolean;
  resultCount: number;
}

const STATUS_OPTIONS: Array<{ value: RecordStatus; label: string }> = [
  { value: 'needs-review', label: 'Needs review' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'rejected', label: 'Rejected' },
];

export function FilterBar({
  filters,
  onChange,
  onReset,
  hideStatusFilter = false,
  resultCount,
}: FilterBarProps) {
  const [supplierDraft, setSupplierDraft] = useState(filters.supplier ?? '');

  function toggleStatus(value: RecordStatus) {
    const current = new Set(filters.status ?? []);
    if (current.has(value)) current.delete(value);
    else current.add(value);
    onChange({ status: current.size ? Array.from(current) : undefined });
  }

  function handleSupplierSubmit(e: React.FormEvent) {
    e.preventDefault();
    onChange({ supplier: supplierDraft.trim() || undefined });
  }

  const hasActive =
    !!filters.supplier ||
    !!filters.status?.length ||
    !!filters.date_from ||
    !!filters.date_to ||
    filters.confidence_min != null ||
    filters.confidence_max != null;

  return (
    <section
      aria-label="Filters"
      className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4"
    >
      {/* Header row: title + result count + clear */}
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-medium text-foreground">Filters</h3>
        <div className="flex items-center gap-3">
          <span className="text-xs text-muted-foreground">
            {resultCount.toLocaleString()} {resultCount === 1 ? 'record' : 'records'}
          </span>
          {hasActive && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onReset}
              className="h-7 text-xs text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" aria-hidden />
              Clear all
            </Button>
          )}
        </div>
      </div>

      {/* Field grid — 12-col responsive: supplier 4, dates 2+2, confidence 2, status takes its own row when present */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
        <form
          onSubmit={handleSupplierSubmit}
          className="space-y-1.5 md:col-span-5 lg:col-span-4"
        >
          <Label htmlFor="filter-supplier" className="text-xs">
            Supplier
          </Label>
          <div className="relative">
            <Search
              className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              id="filter-supplier"
              type="search"
              value={supplierDraft}
              placeholder="Search by supplier name…"
              onChange={(e) => setSupplierDraft(e.target.value)}
              className="pl-9"
            />
          </div>
        </form>

        <div className="space-y-1.5 md:col-span-3 lg:col-span-3">
          <Label htmlFor="filter-date-from" className="text-xs">
            From
          </Label>
          <Input
            id="filter-date-from"
            type="date"
            value={filters.date_from?.slice(0, 10) ?? ''}
            onChange={(e) =>
              onChange({
                date_from: e.target.value
                  ? new Date(e.target.value).toISOString()
                  : undefined,
              })
            }
          />
        </div>

        <div className="space-y-1.5 md:col-span-3 lg:col-span-3">
          <Label htmlFor="filter-date-to" className="text-xs">
            To
          </Label>
          <Input
            id="filter-date-to"
            type="date"
            value={filters.date_to?.slice(0, 10) ?? ''}
            onChange={(e) =>
              onChange({
                date_to: e.target.value
                  ? new Date(e.target.value).toISOString()
                  : undefined,
              })
            }
          />
        </div>

        <div className="space-y-1.5 md:col-span-1 lg:col-span-2">
          <Label htmlFor="filter-conf-min" className="text-xs">
            Conf. ≥%
          </Label>
          <Input
            id="filter-conf-min"
            type="number"
            min={0}
            max={100}
            step={5}
            placeholder="0"
            value={
              filters.confidence_min != null
                ? Math.round(filters.confidence_min * 100)
                : ''
            }
            onChange={(e) =>
              onChange({
                confidence_min: e.target.value
                  ? Number(e.target.value) / 100
                  : undefined,
              })
            }
          />
        </div>
      </div>

      {/* Status row — pill toggles below the field grid */}
      {!hideStatusFilter && (
        <fieldset className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-3">
          <legend className="sr-only">Status</legend>
          <span className="text-xs text-muted-foreground">Status:</span>
          {STATUS_OPTIONS.map((opt) => {
            const checked = filters.status?.includes(opt.value) ?? false;
            return (
              <label
                key={opt.value}
                className={cn(
                  'inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition-colors',
                  checked
                    ? 'border-primary/40 bg-primary/10 text-foreground'
                    : 'border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                <Checkbox
                  checked={checked}
                  onCheckedChange={() => toggleStatus(opt.value)}
                  aria-label={opt.label}
                  className="h-3.5 w-3.5"
                />
                {opt.label}
              </label>
            );
          })}
        </fieldset>
      )}
    </section>
  );
}
