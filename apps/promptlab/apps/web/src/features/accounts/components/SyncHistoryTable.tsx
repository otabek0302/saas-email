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
            const tone =
              evt.status === 'success'
                ? 'text-success'
                : evt.status === 'failed'
                  ? 'text-destructive'
                  : 'text-muted-foreground';
            const Icon =
              evt.status === 'success'
                ? CheckCircle2
                : evt.status === 'failed'
                  ? AlertCircle
                  : Clock;
            return (
              <tr key={evt.id}>
                <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-foreground">
                  {format(parseISO(evt.started_at), 'yyyy-MM-dd HH:mm')}
                </td>
                <td className="px-4 py-3 text-foreground">
                  {evt.messages_fetched.toLocaleString()}
                </td>
                <td className="px-4 py-3 text-foreground">
                  {evt.messages_parsed.toLocaleString()}
                </td>
                <td className="px-4 py-3">
                  <span className={cn('inline-flex items-center gap-1.5', tone)}>
                    <Icon className="h-4 w-4" aria-hidden />
                    <span className="capitalize">{evt.status}</span>
                  </span>
                  {evt.error_message ? (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {evt.error_message}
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
