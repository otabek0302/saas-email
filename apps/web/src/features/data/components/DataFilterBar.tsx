'use client';

/**
 * DataFilterBar — full-text search + sender + date range + amount range
 * for the /data view, with type filter rendered as pill chips below.
 *
 * Search input is debounced 300ms inside this component before pushing
 * the value up to the URL-backed filter state.
 */
import { useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/shared/lib/utils';
import type { DataFilters, DataRecordType } from '../types';
import { useDebouncedValue } from '../hooks/use-debounced-value';

interface DataFilterBarProps {
  filters: DataFilters;
  onChange: (next: Partial<DataFilters>) => void;
  onReset: () => void;
  resultCount: number;
}

const TYPE_PILLS: Array<{ value: DataRecordType | 'all'; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'contact', label: 'Contacts' },
  { value: 'invoice', label: 'Invoices' },
  { value: 'attachment', label: 'Attachments' },
  { value: 'other', label: 'Other' },
];

export function DataFilterBar({
  filters,
  onChange,
  onReset,
  resultCount,
}: DataFilterBarProps) {
  const [searchDraft, setSearchDraft] = useState(filters.q ?? '');
  const debouncedSearch = useDebouncedValue(searchDraft, 300);

  // Push debounced search into URL filter state. Skip the no-op writeback
  // when the new value already matches what's in `filters` to avoid
  // re-renders fighting each other.
  useEffect(() => {
    const trimmed = debouncedSearch.trim() || undefined;
    if (trimmed === (filters.q ?? undefined)) return;
    onChange({ q: trimmed });
    // We intentionally exclude onChange + filters.q so this only fires on
    // debounced input changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch]);

  // Keep input in sync if filters.q changes externally (e.g. reset).
  useEffect(() => {
    setSearchDraft(filters.q ?? '');
  }, [filters.q]);

  const activeType = filters.type?.length === 1 ? filters.type[0] : 'all';

  function selectType(value: DataRecordType | 'all') {
    onChange({ type: value === 'all' ? undefined : [value] });
  }

  const hasActive =
    !!filters.q ||
    !!filters.sender ||
    !!filters.type?.length ||
    !!filters.date_from ||
    !!filters.date_to ||
    filters.amount_min != null ||
    filters.amount_max != null ||
    !!filters.tags?.length;

  return (
    <section
      aria-label="Data filters"
      className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-md">
          <Search
            aria-hidden
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            placeholder="Search subject or preview…"
            value={searchDraft}
            onChange={(e) => setSearchDraft(e.target.value)}
            className="pl-9"
            aria-label="Search data records"
          />
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-muted-foreground">
            {resultCount.toLocaleString()}{' '}
            {resultCount === 1 ? 'record' : 'records'}
          </span>
          {hasActive && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onReset}
              className="gap-1 text-xs"
            >
              <X className="h-3.5 w-3.5" aria-hidden />
              Clear
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          Sender
          <Input
            type="text"
            value={filters.sender ?? ''}
            onChange={(e) =>
              onChange({ sender: e.target.value.trim() || undefined })
            }
            placeholder="e.g. ops@acme.com"
            className="h-9"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          Date from
          <Input
            type="date"
            value={filters.date_from?.slice(0, 10) ?? ''}
            onChange={(e) =>
              onChange({
                date_from: e.target.value
                  ? new Date(e.target.value).toISOString()
                  : undefined,
              })
            }
            className="h-9"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          Date to
          <Input
            type="date"
            value={filters.date_to?.slice(0, 10) ?? ''}
            onChange={(e) =>
              onChange({
                date_to: e.target.value
                  ? new Date(e.target.value).toISOString()
                  : undefined,
              })
            }
            className="h-9"
          />
        </label>
        <div className="flex gap-2">
          <label className="flex flex-1 flex-col gap-1 text-xs font-medium text-muted-foreground">
            Amount min
            <Input
              type="number"
              inputMode="decimal"
              value={filters.amount_min ?? ''}
              onChange={(e) =>
                onChange({
                  amount_min: e.target.value
                    ? Number(e.target.value)
                    : undefined,
                })
              }
              className="h-9"
            />
          </label>
          <label className="flex flex-1 flex-col gap-1 text-xs font-medium text-muted-foreground">
            Amount max
            <Input
              type="number"
              inputMode="decimal"
              value={filters.amount_max ?? ''}
              onChange={(e) =>
                onChange({
                  amount_max: e.target.value
                    ? Number(e.target.value)
                    : undefined,
                })
              }
              className="h-9"
            />
          </label>
        </div>
      </div>

      <div
        role="group"
        aria-label="Filter by type"
        className="flex flex-wrap items-center gap-2"
      >
        {TYPE_PILLS.map((pill) => {
          const isActive = activeType === pill.value;
          return (
            <button
              key={pill.value}
              type="button"
              onClick={() => selectType(pill.value)}
              aria-pressed={isActive}
              className={cn(
                'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                'focus:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                isActive
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-muted/40 text-muted-foreground hover:bg-muted',
              )}
            >
              {pill.label}
            </button>
          );
        })}
      </div>
    </section>
  );
}
