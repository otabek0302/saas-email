'use client';

/**
 * FilterChips — compact, dismissible summary of active filters.
 *
 * Rendered below FilterBar when at least one filter is active so the
 * user can scan + clear individual constraints without re-opening the
 * full bar.
 */
import { X } from 'lucide-react';
import type { ExtractedFilters } from '../types';

interface FilterChipsProps {
  filters: ExtractedFilters;
  onChange: (next: Partial<ExtractedFilters>) => void;
}

interface Chip {
  key: string;
  label: string;
  clear: () => void;
}

export function FilterChips({ filters, onChange }: FilterChipsProps) {
  const chips: Chip[] = [];

  if (filters.supplier) {
    chips.push({
      key: 'supplier',
      label: `Supplier: ${filters.supplier}`,
      clear: () => onChange({ supplier: undefined }),
    });
  }
  if (filters.status?.length) {
    chips.push({
      key: 'status',
      label: `Status: ${filters.status.join(', ')}`,
      clear: () => onChange({ status: undefined }),
    });
  }
  if (filters.date_from) {
    chips.push({
      key: 'date_from',
      label: `From ${filters.date_from.slice(0, 10)}`,
      clear: () => onChange({ date_from: undefined }),
    });
  }
  if (filters.date_to) {
    chips.push({
      key: 'date_to',
      label: `To ${filters.date_to.slice(0, 10)}`,
      clear: () => onChange({ date_to: undefined }),
    });
  }
  if (filters.confidence_min != null) {
    chips.push({
      key: 'conf_min',
      label: `Confidence ≥ ${Math.round(filters.confidence_min * 100)}%`,
      clear: () => onChange({ confidence_min: undefined }),
    });
  }
  if (filters.confidence_max != null) {
    chips.push({
      key: 'conf_max',
      label: `Confidence ≤ ${Math.round(filters.confidence_max * 100)}%`,
      clear: () => onChange({ confidence_max: undefined }),
    });
  }

  if (chips.length === 0) return null;

  return (
    <ul aria-label="Active filters" className="flex flex-wrap gap-2">
      {chips.map((chip) => (
        <li
          key={chip.key}
          className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/40 px-2.5 py-0.5 text-xs"
        >
          <span>{chip.label}</span>
          <button
            type="button"
            onClick={chip.clear}
            aria-label={`Clear ${chip.label}`}
            className="rounded-full p-0.5 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="h-3 w-3" aria-hidden />
          </button>
        </li>
      ))}
    </ul>
  );
}
