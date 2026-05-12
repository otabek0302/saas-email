'use client';

/**
 * Exports hooks (TASK-101).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  createExport,
  getExport,
  listExports,
} from '../api/client';
import type { CreateExportInput } from '../types';

const EXPORTS_KEY = ['exports'] as const;
const EXPORT_KEY = (id: string) => ['exports', id] as const;

export function useExports() {
  return useQuery({
    queryKey: EXPORTS_KEY,
    queryFn: listExports,
    staleTime: 15 * 1000,
    // Poll while any export is running so the status badge updates live.
    refetchInterval: (query) => {
      const data = query.state.data;
      if (!data) return false;
      const hasActive = data.some(
        (e) => e.status === 'queued' || e.status === 'running',
      );
      return hasActive ? 5000 : false;
    },
  });
}

export function useExport(id: string | null) {
  return useQuery({
    queryKey: id ? EXPORT_KEY(id) : ['exports', 'none'],
    queryFn: () => getExport(id as string),
    enabled: Boolean(id),
  });
}

export function useCreateExport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateExportInput) => createExport(input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: EXPORTS_KEY });
    },
  });
}
