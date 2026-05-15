'use client';

/**
 * Plan-quota gating hook.
 *
 * Wraps `GET /api/workspaces/limits` with TanStack Query so the sidebar
 * switcher's "+ Create workspace" affordance and the onboarding page
 * can read `{ plan, current, max, canCreate }` consistently.
 *
 * Cache key: `['workspaces', 'limits']`. Mutations that change the
 * workspace count (create / delete) should invalidate this key.
 */

import { useQuery } from '@tanstack/react-query';
import {
  getWorkspaceLimits,
  type WorkspaceLimits,
} from '@/features/workspace/api/onboarding';

export interface UseWorkspaceLimitsResult {
  plan: WorkspaceLimits['plan'] | null;
  current: number;
  max: number;
  canCreate: boolean;
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
  refetch: () => Promise<unknown>;
}

export function useWorkspaceLimits(): UseWorkspaceLimitsResult {
  const query = useQuery<WorkspaceLimits, Error>({
    queryKey: ['workspaces', 'limits'],
    queryFn: ({ signal }) => getWorkspaceLimits(signal),
    staleTime: 30_000,
    retry: 1,
  });

  return {
    plan: query.data?.plan ?? null,
    current: query.data?.current ?? 0,
    max: query.data?.max ?? 0,
    // Default false while loading so the UI doesn't briefly flash an
    // enabled "Create" button before the quota gate kicks in.
    canCreate: query.data?.canCreate ?? false,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}
