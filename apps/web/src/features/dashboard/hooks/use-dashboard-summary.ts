'use client';

/**
 * useDashboardSummary — TanStack Query wrapper around /api/dashboard/summary.
 *
 * Resolves the active workspace id from two sources in priority order:
 *   1. The `useSession().workspaceId` cookie reader
 *   2. The first workspace returned by `useMyWorkspaces()` (covers the
 *      post-Google-OAuth race where the dashboard mounts BEFORE the
 *      sidebar effect has written the cookie)
 *
 * The query is disabled until we have a resolved id — otherwise the API
 * returns 400 (WORKSPACE_REQUIRED) or 403 (cookie carries another user's
 * workspace id from a stale session). The query key includes the id so a
 * workspace switch invalidates correctly.
 *
 * Refetches every 60s so the cards reflect new ingestion without a
 * page reload.
 */
import { useQuery } from '@tanstack/react-query';
import { getDashboardSummary } from '../api/client';
import { useSession } from '@/features/auth/hooks/use-session';
import { useMyWorkspaces } from '@/features/workspace/hooks/use-workspace';

export function useDashboardSummary() {
  const { workspaceId: sessionWorkspaceId } = useSession();
  const workspaces = useMyWorkspaces();
  const fallbackId = workspaces.data?.[0]?.id ?? null;
  const workspaceId = sessionWorkspaceId ?? fallbackId;
  // Wait for the workspaces list to settle before claiming "no workspace".
  // Otherwise the first paint after Google OAuth fires the query with id=null,
  // gets a 400, and surfaces "Failed to load dashboard summary."
  const ready = Boolean(workspaceId) && !workspaces.isLoading;
  return useQuery({
    queryKey: ['dashboard', 'summary', workspaceId ?? 'none'],
    queryFn: getDashboardSummary,
    enabled: ready,
    staleTime: 60_000,
    refetchInterval: 60_000,
  });
}
