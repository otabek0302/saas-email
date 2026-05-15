'use client';

/**
 * useDashboardSummary — TanStack Query wrapper around /api/dashboard/summary.
 *
 * Gated on `useSession().workspaceId` so we never fire the request before
 * the workspace cookie is seeded — otherwise the API returns 400
 * (WORKSPACE_REQUIRED) or 403 (when the cookie still carries a
 * previous user's workspace id).
 *
 * Refetches every 60s so the cards reflect new ingestion without a
 * page reload (and without the WS plumbing the inbox uses).
 */
import { useQuery } from '@tanstack/react-query';
import { getDashboardSummary } from '../api/client';
import { useSession } from '@/features/auth/hooks/use-session';

export function useDashboardSummary() {
  const { workspaceId } = useSession();
  return useQuery({
    queryKey: ['dashboard', 'summary', workspaceId ?? 'none'],
    queryFn: getDashboardSummary,
    enabled: Boolean(workspaceId),
    staleTime: 60_000,
    refetchInterval: 60_000,
  });
}
