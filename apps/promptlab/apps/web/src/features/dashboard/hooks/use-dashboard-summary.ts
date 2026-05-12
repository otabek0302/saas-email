'use client';

/**
 * useDashboardSummary — TanStack Query wrapper around /v1/dashboard/summary.
 *
 * Refetches every 60s so the cards reflect new ingestion without a
 * page reload (and without the WS plumbing the inbox uses).
 */
import { useQuery } from '@tanstack/react-query';
import { getDashboardSummary } from '../api/client';

export function useDashboardSummary() {
  return useQuery({
    queryKey: ['dashboard', 'summary'],
    queryFn: getDashboardSummary,
    staleTime: 60_000,
    refetchInterval: 60_000,
  });
}
