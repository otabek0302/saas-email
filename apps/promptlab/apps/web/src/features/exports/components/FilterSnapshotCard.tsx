'use client';

/**
 * Filter snapshot card (TASK-101).
 *
 * Auto-imports the current /inbox/extracted filters from the page's URL
 * query state (passed in via props) and renders them as read-only chips so
 * the buyer can confirm "yes — this is the set I want to export".
 */
import { Filter } from 'lucide-react';

interface FilterSnapshotCardProps {
  snapshot: Record<string, unknown>;
}

function describe(value: unknown): string {
  if (value == null) return '—';
  if (Array.isArray(value)) return value.join(', ');
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
}

const FRIENDLY_LABEL: Record<string, string> = {
  supplier: 'Supplier',
  status: 'Status',
  date_from: 'From',
  date_to: 'To',
  confidence_min: 'Min confidence',
  confidence_max: 'Max confidence',
  sort: 'Sort',
};

export function FilterSnapshotCard({ snapshot }: FilterSnapshotCardProps) {
  const entries = Object.entries(snapshot).filter(([, v]) => v != null && v !== '');

  return (
    <section className="flex flex-col gap-3 rounded-xl border bg-card p-5">
      <header className="flex items-center gap-2">
        <Filter aria-hidden className="h-4 w-4 text-muted-foreground" />
        <h2 className="text-sm font-semibold text-foreground">
          Filter snapshot
        </h2>
      </header>

      {entries.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No filters applied — the export will include all records you can see.
        </p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {entries.map(([key, value]) => (
            <li
              key={key}
              className="flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-xs text-foreground"
            >
              <span className="font-medium">
                {FRIENDLY_LABEL[key] ?? key}:
              </span>
              <span className="font-mono">{describe(value)}</span>
            </li>
          ))}
        </ul>
      )}

      <p className="text-xs text-muted-foreground">
        These filters are captured as a snapshot — the export reflects what
        you can see right now, even if filters change later.
      </p>
    </section>
  );
}
