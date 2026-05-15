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
    <main className="container mx-auto flex flex-col gap-6 px-4 py-10">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-2">
          <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
            /exports
          </p>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">
            Exports
          </h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Download CSV or XLSX snapshots of your extracted records. Files
            are signed for 7 days, then expire automatically.
          </p>
        </div>
        <Button asChild>
          <Link href="/exports/new">
            <Plus className="h-4 w-4" /> New export
          </Link>
        </Button>
      </header>

      <ExportProgress records={data ?? []} />

      {isLoading ? (
        <div className="flex items-center justify-center rounded-lg border border-dashed p-12">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-label="Loading" />
        </div>
      ) : isError ? (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4">
          <p className="text-sm text-destructive">
            {(error as Error | undefined)?.message ?? 'Could not load exports.'}
          </p>
          <Button type="button" variant="outline" size="sm" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      ) : !data || data.length === 0 ? (
        <p className="rounded-lg border border-dashed p-12 text-center text-sm text-muted-foreground">
          No exports yet. Start by creating one from the inbox or here.
        </p>
      ) : (
        <div className="overflow-hidden rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th scope="col" className="px-4 py-2 text-left font-medium">
                  Format
                </th>
                <th scope="col" className="px-4 py-2 text-left font-medium">
                  Size
                </th>
                <th scope="col" className="px-4 py-2 text-left font-medium">
                  Status
                </th>
                <th scope="col" className="px-4 py-2 text-left font-medium">
                  Expires
                </th>
                <th scope="col" className="px-4 py-2 text-right font-medium">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-card">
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
