'use client';

/**
 * useActiveWorkspaceId — the canonical "what workspace am I in?" hook.
 *
 * Returns the workspace id from the cookie ONLY when it's verified to be
 * one the signed-in user actually owns/belongs to. Otherwise it falls back
 * to the first workspace the API returned, or null while loading.
 *
 * Why this exists: the older code path read the cookie directly via
 * `useSession().workspaceId`, which could return a stale id left over from
 * a previous user. The API correctly responded 403 to those requests, but
 * the UI was firing them every page load. This hook is the single source
 * of truth for "the workspace id I should be passing as X-Workspace-Id".
 *
 * Use this in every feature hook that gates on workspaceId. Use `null` as
 * a signal to disable the query (TanStack `enabled: Boolean(activeWsId)`).
 */

import * as React from 'react';
import { useSession } from './use-session';
import { useMyWorkspaces } from '@/features/workspace/hooks/use-workspace';

interface UseActiveWorkspaceIdResult {
  /** The workspace id to send as X-Workspace-Id, or `null` if not ready. */
  workspaceId: string | null;
  /** True while either the session or the workspaces query is still loading. */
  isLoading: boolean;
}

export function useActiveWorkspaceId(): UseActiveWorkspaceIdResult {
  const { workspaceId: cookieWorkspaceId, isLoading: sessionLoading } = useSession();
  const workspacesQuery = useMyWorkspaces();

  const result = React.useMemo<UseActiveWorkspaceIdResult>(() => {
    if (sessionLoading || workspacesQuery.isLoading) {
      return { workspaceId: null, isLoading: true };
    }
    const owned = workspacesQuery.data ?? [];
    if (owned.length === 0) {
      return { workspaceId: null, isLoading: false };
    }
    const cookieIsOwned =
      cookieWorkspaceId && owned.some((w) => w.id === cookieWorkspaceId);
    return {
      workspaceId: cookieIsOwned ? cookieWorkspaceId : owned[0]?.id ?? null,
      isLoading: false,
    };
  }, [
    cookieWorkspaceId,
    sessionLoading,
    workspacesQuery.data,
    workspacesQuery.isLoading,
  ]);

  return result;
}
