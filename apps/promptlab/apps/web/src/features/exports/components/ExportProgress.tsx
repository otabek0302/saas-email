'use client';

/**
 * Live export-progress indicator (TASK-101).
 *
 * Shown above the list when at least one export is `queued` or `running`.
 * Polling lives in `useExports` (see refetchInterval).
 */
import { Loader2 } from 'lucide-react';

import type { ExportRecord } from '../types';

interface ExportProgressProps {
  records: ReadonlyArray<ExportRecord>;
}

export function ExportProgress({ records }: ExportProgressProps) {
  const active = records.filter(
    (r) => r.status === 'queued' || r.status === 'running',
  );
  if (active.length === 0) return null;

  return (
    <aside
      role="status"
      className="flex items-center gap-3 rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm"
    >
      <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden />
      <p className="text-foreground">
        {active.length} export{active.length === 1 ? '' : 's'} in progress —
        the table refreshes automatically every few seconds.
      </p>
    </aside>
  );
}
