'use client';

/**
 * Sync history table (TASK-063).
 *
 * Shows the last N sync runs for an account on the detail page.
 */
import { format, parseISO } from 'date-fns';
import { AlertCircle, CheckCircle2, Clock } from 'lucide-react';

import { cn } from '@/shared/lib/utils';
import type { SyncEvent } from '../types';

interface SyncHistoryTableProps {
  events: ReadonlyArray<SyncEvent>;
}

export function SyncHistoryTable({ events }: SyncHistoryTableProps) {
  if (events.length === 0) {
    return (
      <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
        No syncs have run yet.
      </p>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg border">
      <table className="w-full divide-y text-sm">
        <thead className="bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
          <tr>
            <th scope="col" className="px-4 py-2 text-left font-medium">
              Started
            </th>
            <th scope="col" className="px-4 py-2 text-left font-medium">
              Fetched
            </th>
            <th scope="col" className="px-4 py-2 text-left font-medium">
              Parsed
            </th>
            <th scope="col" className="px-4 py-2 text-left font-medium">
              Status
            </th>
          </tr>
        </thead>
        <tbody className="divide-y bg-card">
          {events.map((evt) => {
            // API field-name mismatch shim — the backend currently returns
            // SyncJobSnapshot ({status, processed, total}) instead of the
            // legacy SyncEvent shape ({started_at, messages_fetched, ...}).
            // Read both and default safely so the table renders either way.
            const raw = evt as unknown as Record<string, unknown>;
            const startedAtIso =
              (raw['started_at'] as string | undefined) ??
              (raw['startedAt'] as string | undefined) ??
              null;
            const fetched =
              (raw['messages_fetched'] as number | undefined) ??
              (raw['processed'] as number | undefined) ??
              (raw['total'] as number | undefined) ??
              0;
            const parsed =
              (raw['messages_parsed'] as number | undefined) ??
              (raw['processed'] as number | undefined) ??
              0;
            const statusRaw =
              (raw['status'] as string | undefined) ?? 'pending';
            const status =
              statusRaw === 'completed'
                ? 'success'
                : statusRaw === 'failed'
                  ? 'failed'
                  : statusRaw;
            const errorMessage =
              (raw['error_message'] as string | undefined) ??
              (raw['last_error'] as string | undefined) ??
              null;

            const tone =
              status === 'success'
                ? 'text-success'
                : status === 'failed'
                  ? 'text-destructive'
                  : 'text-muted-foreground';
            const Icon =
              status === 'success'
                ? CheckCircle2
                : status === 'failed'
                  ? AlertCircle
                  : Clock;
            return (
              <tr key={evt.id}>
                <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-foreground">
                  {startedAtIso ? format(parseISO(startedAtIso), 'yyyy-MM-dd HH:mm') : '—'}
                </td>
                <td className="px-4 py-3 text-foreground">
                  {fetched.toLocaleString()}
                </td>
                <td className="px-4 py-3 text-foreground">
                  {parsed.toLocaleString()}
                </td>
                <td className="px-4 py-3">
                  <span className={cn('inline-flex items-center gap-1.5', tone)}>
                    <Icon className="h-4 w-4" aria-hidden />
                    <span className="capitalize">{status}</span>
                  </span>
                  {errorMessage ? (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {errorMessage}
                    </p>
                  ) : null}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
