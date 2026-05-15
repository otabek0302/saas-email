'use client';

/**
 * Exports list page (TASK-101).
 *
 * Columns per worker spec: format / size / status / expires_at + a
 * Download action visible only when status==='ready' AND not expired.
 * Live polling for queued/running exports happens inside `useExports`.
 */
import Link from 'next/link';
import { Loader2, Plus } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { ExportProgress, ExportRow } from '@/features/exports/components';
import { useExports } from '@/features/exports/hooks/use-exports';

export default function ExportsPage() {
  const { data, isLoading, isError, error, refetch } = useExports();

  return (
    <main className="container mx-auto flex flex-col gap-5 px-4 py-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Exports
          </h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            CSV / XLSX snapshots of your extracted records. Signed for 7 days, then expire.
          </p>
        </div>
        <Button asChild size="sm">
          <Link href="/exports/new">
            <Plus className="h-4 w-4" /> New export
          </Link>
        </Button>
      </header>

      <ExportProgress records={data ?? []} />

      {isLoading ? (
        <div className="flex items-center justify-center rounded-lg border border-dashed p-10">
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-label="Loading" />
        </div>
      ) : isError ? (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-destructive/30 p-4">
          <p className="text-sm text-destructive">
            {(error as Error | undefined)?.message ?? 'Could not load exports.'}
          </p>
          <Button type="button" variant="outline" size="sm" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      ) : !data || data.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          No exports yet. Start by creating one from the inbox or here.
        </p>
      ) : (
        <div className="overflow-hidden rounded-lg border bg-card">
          <table className="w-full text-sm">
            <thead className="border-b text-[11px] uppercase tracking-wider text-muted-foreground">
              <tr>
                <th scope="col" className="h-9 px-3 text-left font-medium">
                  Format
                </th>
                <th scope="col" className="h-9 px-3 text-left font-medium">
                  Size
                </th>
                <th scope="col" className="h-9 px-3 text-left font-medium">
                  Status
                </th>
                <th scope="col" className="h-9 px-3 text-left font-medium">
                  Expires
                </th>
                <th scope="col" className="h-9 px-3 text-right font-medium">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {data.map((record) => (
                <ExportRow key={record.id} record={record} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
