'use client';

/**
 * Session hook (TASK-013).
 *
 * Read-only access to the current authenticated user + active workspace id.
 * Backed by TanStack Query so any mutation that calls `/auth/me` invalidates
 * everywhere. Workspace id is sourced from a non-HttpOnly cookie set on
 * sign-in (mirrors the HttpOnly refresh-token cookie), enabling client-side
 * reads without an extra round trip.
 *
 * Stub-friendly: if mocks are enabled the hook still calls `authApi.me()`
 * which returns a fixture.
 */

import { useQuery } from '@tanstack/react-query';
import { authApi, type SessionUser } from '@/features/auth/api/client';

const WS_COOKIE = 'promptlab_workspace_id';

function readWorkspaceCookie(): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(
    new RegExp(`(?:^|;\\s*)${WS_COOKIE}=([^;]+)`),
  );
  const value = match?.[1];
  return value ? decodeURIComponent(value) : null;
}

export interface UseSessionResult {
  user: SessionUser | null;
  workspaceId: string | null;
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
  refetch: () => Promise<unknown>;
}

export function useSession(): UseSessionResult {
  const query = useQuery<SessionUser, Error>({
    queryKey: ['auth', 'me'],
    queryFn: () => authApi.me(),
    retry: false,
    staleTime: 60_000,
  });

  const cookieWs = readWorkspaceCookie();
  const workspaceId = cookieWs ?? query.data?.defaultWorkspaceId ?? null;

  return {
    user: query.data ?? null,
    workspaceId,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}
