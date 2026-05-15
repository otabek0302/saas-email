'use client';

/**
 * useData / useDataDetail — TanStack Query wrappers for the generic
 * /data view. URL search params are the source of truth for filters so
 * /data state is deep-linkable (matches the inbox pattern).
 */
import { useCallback, useMemo } from 'react';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { getData, listData, updateData } from '../api/client';
import type {
  DataFilters,
  DataPatch,
  DataRecord,
  DataRecordType,
} from '../types';

const VALID_TYPES: ReadonlyArray<DataRecordType> = [
  'contact',
  'invoice',
  'attachment',
  'other',
];

function parseFilters(params: URLSearchParams): DataFilters {
  const type = params
    .get('type')
    ?.split(',')
    .filter((t): t is DataRecordType =>
      (VALID_TYPES as ReadonlyArray<string>).includes(t),
    );
  const tags = params.get('tags')?.split(',').filter(Boolean);
  const amountMin = params.get('amount_min');
  const amountMax = params.get('amount_max');
  const page = params.get('page');
  const limit = params.get('limit');
  const sort = params.get('sort') as DataFilters['sort'] | null;

  return {
    q: params.get('q') ?? undefined,
    sender: params.get('sender') ?? undefined,
    type: type?.length ? type : undefined,
    date_from: params.get('date_from') ?? undefined,
    date_to: params.get('date_to') ?? undefined,
    amount_min: amountMin ? Number(amountMin) : undefined,
    amount_max: amountMax ? Number(amountMax) : undefined,
    tags: tags?.length ? tags : undefined,
    sort: sort ?? 'newest',
    page: page ? Number(page) : 1,
    limit: limit ? Number(limit) : 50,
  };
}

function filtersToParams(f: DataFilters): URLSearchParams {
  const p = new URLSearchParams();
  if (f.q) p.set('q', f.q);
  if (f.sender) p.set('sender', f.sender);
  if (f.type?.length) p.set('type', f.type.join(','));
  if (f.date_from) p.set('date_from', f.date_from);
  if (f.date_to) p.set('date_to', f.date_to);
  if (f.amount_min != null) p.set('amount_min', String(f.amount_min));
  if (f.amount_max != null) p.set('amount_max', String(f.amount_max));
  if (f.tags?.length) p.set('tags', f.tags.join(','));
  if (f.sort && f.sort !== 'newest') p.set('sort', f.sort);
  if (f.page && f.page !== 1) p.set('page', String(f.page));
  if (f.limit && f.limit !== 50) p.set('limit', String(f.limit));
  return p;
}

export interface UseDataResult {
  records: DataRecord[];
  total: number;
  page: number;
  limit: number;
  facets: {
    senders: Array<{ value: string; count: number }>;
    tags: Array<{ value: string; count: number }>;
    types: Array<{ value: DataRecordType; count: number }>;
  };
  filters: DataFilters;
  isLoading: boolean;
  isFetching: boolean;
  error: unknown;
  setFilters: (next: Partial<DataFilters>) => void;
  resetFilters: () => void;
}

export function useData(): UseDataResult {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const filters = useMemo(
    () => parseFilters(new URLSearchParams(searchParams.toString())),
    [searchParams],
  );

  const query = useQuery({
    queryKey: ['data', 'list', filters],
    queryFn: () => listData(filters),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });

  const setFilters = useCallback(
    (next: Partial<DataFilters>) => {
      const merged: DataFilters = { ...filters, ...next };
      // Snap to page 1 when anything other than `page` changes.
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
  }, [pathname, router]);

  return {
    records: query.data?.records ?? [],
    total: query.data?.total ?? 0,
    page: query.data?.page ?? filters.page ?? 1,
    limit: query.data?.limit ?? filters.limit ?? 50,
    facets: query.data?.facets ?? { senders: [], tags: [], types: [] },
    filters,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    error: query.error,
    setFilters,
    resetFilters,
  };
}

export function useDataDetail(id: string | null) {
  return useQuery({
    queryKey: ['data', 'detail', id],
    queryFn: () => getData(id!),
    enabled: id != null,
  });
}

export function useUpdateData(id: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (patch: DataPatch) => {
      if (!id) throw new Error('No record id');
      return updateData(id, patch);
    },
    onSuccess: (next) => {
      qc.setQueryData(['data', 'detail', id], next);
      qc.invalidateQueries({ queryKey: ['data', 'list'] });
    },
  });
}
