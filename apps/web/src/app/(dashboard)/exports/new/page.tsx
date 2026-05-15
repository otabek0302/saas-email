'use client';

/**
 * Create export page (TASK-101).
 *
 * Worker spec (extended):
 *  - Filter snapshot auto-imported from current /inbox/extracted filters
 *    (via URL query state)
 *  - Format picker (CSV / XLSX / JSON / ZIP)
 *  - Paid formats disabled with tooltip on Free tier; trialing/Pro see
 *    every option unlocked.
 */
import * as React from 'react';
import { Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Loader2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  FilterSnapshotCard,
  FormatPicker,
} from '@/features/exports/components';
import { useCreateExport } from '@/features/exports/hooks/use-exports';
import { usePlan } from '@/features/billing/hooks/use-plan';
import type { ExportFormat } from '@/features/exports/types';

/**
 * Pluck inbox filters out of the URL. We support every query param that the
 * inbox page emits (supplier, status, date_from, date_to, confidence_min,
 * confidence_max, sort) — see features/inbox/types.ts.
 */
function readFiltersFromUrl(params: URLSearchParams): Record<string, unknown> {
  const snapshot: Record<string, unknown> = {};
  const supplier = params.get('supplier');
  if (supplier) snapshot.supplier = supplier;
  const status = params.get('status');
  if (status) snapshot.status = status.split(',');
  const dateFrom = params.get('date_from');
  if (dateFrom) snapshot.date_from = dateFrom;
  const dateTo = params.get('date_to');
  if (dateTo) snapshot.date_to = dateTo;
  const confMin = params.get('confidence_min');
  if (confMin) snapshot.confidence_min = Number(confMin);
  const confMax = params.get('confidence_max');
  if (confMax) snapshot.confidence_max = Number(confMax);
  const sort = params.get('sort');
  if (sort) snapshot.sort = sort;
  return snapshot;
}

function NewExportInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { data: plan } = usePlan();
  const create = useCreateExport();

  const snapshot = React.useMemo(
    () => readFiltersFromUrl(params),
    [params],
  );

  const [format, setFormat] = React.useState<ExportFormat>('csv');
  // Trialing accounts (3-day Pro trial) and any paid plan unlock the full
  // format surface. Free tier remains CSV-only.
  const isPro =
    plan?.plan === 'trial' ||
    plan?.plan === 'pro' ||
    plan?.plan === 'enterprise' ||
    plan?.plan === 'custom';

  const submit = async () => {
    try {
      await create.mutateAsync({ format, filter_snapshot: snapshot });
      router.push('/exports');
    } catch {
      // surfaced inline below
    }
  };

  return (
    <main className="container mx-auto flex max-w-2xl flex-col gap-8 px-4 py-10">
      <header className="flex flex-col gap-2">
        <Button asChild variant="ghost" size="sm" className="self-start">
          <Link href="/exports">
            <ArrowLeft className="h-4 w-4" /> Exports
          </Link>
        </Button>
        <h1 className="text-2xl font-semibold text-foreground">New export</h1>
        <p className="text-sm text-muted-foreground">
          Pick a format and confirm the filter snapshot. The file generates
          in the background — you&apos;ll see it on the list when ready.
        </p>
      </header>

      <FilterSnapshotCard snapshot={snapshot} />

      <FormatPicker value={format} onChange={setFormat} isPro={isPro} />

      {create.isError ? (
        <p
          className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
          role="alert"
        >
          {(create.error as Error)?.message ?? 'Could not create export.'}
        </p>
      ) : null}

      <div className="flex items-center justify-end gap-3">
        <Button asChild variant="outline">
          <Link href="/exports">Cancel</Link>
        </Button>
        <Button type="button" onClick={submit} disabled={create.isPending}>
          {create.isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> Queuing…
            </>
          ) : (
            'Create export'
          )}
        </Button>
      </div>
    </main>
  );
}

export default function NewExportPage() {
  return (
    <Suspense fallback={<main className="container mx-auto px-4 py-10" />}>
      <NewExportInner />
    </Suspense>
  );
}
