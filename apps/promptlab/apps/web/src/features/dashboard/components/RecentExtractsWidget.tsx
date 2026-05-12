/**
 * RecentExtractsWidget — last 10 extracted records as a quick-scan list.
 *
 * Worker spec §6 (TASK-095): "Recent extracts widget — last 10 records
 * with quick links to /inbox/extracted/:id".
 */
import Link from 'next/link';
import { format, parseISO } from 'date-fns';
import { ChevronRight } from 'lucide-react';
import { StatusBadge } from '@/shared/components/status-badge';
import type { ExtractedRecord } from '@/features/inbox/types';

interface RecentExtractsWidgetProps {
  records: ExtractedRecord[];
}

export function RecentExtractsWidget({ records }: RecentExtractsWidgetProps) {
  return (
    <section
      aria-label="Recent extracts"
      className="flex flex-col rounded-lg border border-border bg-card"
    >
      <header className="flex items-center justify-between border-b border-border px-5 py-3">
        <h2 className="text-sm font-semibold text-foreground">Recent extracts</h2>
        <Link
          href="/inbox/extracted"
          className="text-xs font-medium text-primary underline-offset-4 hover:underline"
        >
          View all
        </Link>
      </header>
      {records.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-muted-foreground">
          No records yet — connect a mailbox to start extracting.
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {records.slice(0, 10).map((r) => (
            <li key={r.id}>
              <Link
                href={`/inbox/extracted/${r.id}`}
                className="flex items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-none"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">
                    {r.supplier}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {r.product_or_sku}
                    {r.quantity != null && ` · ${r.quantity.toLocaleString()} units`}
                  </p>
                </div>
                <div className="flex items-center gap-3 text-right">
                  <span className="text-xs text-muted-foreground">
                    {format(parseISO(r.date_received), 'MMM d')}
                  </span>
                  <StatusBadge status={r.status} />
                  <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
