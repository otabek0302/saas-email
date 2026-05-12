'use client';

/**
 * useExtractedRecords (TASK-093).
 *
 * Reads filters from URL search params, fetches via TanStack Query,
 * exposes paged data + filter mutators. Filter state is the single
 * source of truth — keep it deep-linkable.
 */
import { useCallback, useMemo } from 'react';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { listExtracted } from '../api/client';
import type { ExtractedFilters, ExtractedRecord } from '../types';
import type { RecordStatus } from '@promptlab/types';

const VALID_STATUS: ReadonlyArray<RecordStatus> = [
  'needs-review',
  'confirmed',
  'rejected',
];

function parseFilters(params: URLSearchParams): ExtractedFilters {
  const status = params
    .get('status')
    ?.split(',')
    .filter((s): s is RecordStatus =>
      (VALID_STATUS as ReadonlyArray<string>).includes(s),
    );
  const confidenceMin = params.get('confidence_min');
  const confidenceMax = params.get('confidence_max');
  const page = params.get('page');
  const limit = params.get('limit');
  const sort = params.get('sort') as ExtractedFilters['sort'] | null;

  return {
    supplier: params.get('supplier') ?? undefined,
    status: status?.length ? status : undefined,
    date_from: params.get('date_from') ?? undefined,
    date_to: params.get('date_to') ?? undefined,
    confidence_min: confidenceMin ? Number(confidenceMin) : undefined,
    confidence_max: confidenceMax ? Number(confidenceMax) : undefined,
    sort: sort ?? 'newest',
    page: page ? Number(page) : 1,
    limit: limit ? Number(limit) : 50,
  };
}

function filtersToParams(filters: ExtractedFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.supplier) params.set('supplier', filters.supplier);
  if (filters.status?.length) params.set('status', filters.status.join(','));
  if (filters.date_from) params.set('date_from', filters.date_from);
  if (filters.date_to) params.set('date_to', filters.date_to);
  if (filters.confidence_min != null)
    params.set('confidence_min', String(filters.confidence_min));
  if (filters.confidence_max != null)
    params.set('confidence_max', String(filters.confidence_max));
  if (filters.sort && filters.sort !== 'newest')
    params.set('sort', filters.sort);
  if (filters.page && filters.page !== 1) params.set('page', String(filters.page));
  if (filters.limit && filters.limit !== 50) params.set('limit', String(filters.limit));
  return params;
}

interface UseExtractedRecordsResult {
  records: ExtractedRecord[];
  total: number;
  page: number;
  limit: number;
  filters: ExtractedFilters;
  isLoading: boolean;
  isFetching: boolean;
  error: unknown;
  setFilters: (next: Partial<ExtractedFilters>) => void;
  resetFilters: () => void;
}

export function useExtractedRecords(
  options: { restrictToConfirmed?: boolean } = {},
): UseExtractedRecordsResult {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const filters = useMemo(() => {
    const parsed = parseFilters(new URLSearchParams(searchParams.toString()));
    if (options.restrictToConfirmed) {
      return { ...parsed, status: ['confirmed' as const] };
    }
    return parsed;
  }, [searchParams, options.restrictToConfirmed]);

  const query = useQuery({
    queryKey: ['inbox', 'extracted', filters],
    queryFn: () => listExtracted(filters),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });

  const setFilters = useCallback(
    (next: Partial<ExtractedFilters>) => {
      const merged: ExtractedFilters = { ...filters, ...next };
      // When filters change, snap back to page 1 unless caller set it explicitly
      if (next.page == null && Object.keys(next).some((k) => k !== 'page')) {
        merged.page = 1;
      }
      const params = filtersToParams(merged);
      const qs = params.toString();
      router.replace(`${pathname}${qs ? `?${qs}` : ''}`, { scroll: false });
    },
    [filters, pathname, router],
  );

  const resetFilters = useCallback(() => {
    router.replace(pathname, { scroll: false });
  }, [router, pathname]);

  return {
    records: query.data?.records ?? [],
    total: query.data?.total ?? 0,
    page: query.data?.page ?? filters.page ?? 1,
    limit: query.data?.limit ?? filters.limit ?? 50,
    filters,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    error: query.error,
    setFilters,
    resetFilters,
  };
}
