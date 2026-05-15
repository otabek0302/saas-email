'use client';

/**
 * Session hook.
 *
 * Read-only access to the current authenticated user + active workspace id.
 * Backed by TanStack Query so any mutation that calls `/auth/me` invalidates
 * everywhere. Workspace id is sourced from a non-HttpOnly cookie set on
 * sign-in (mirrors the HttpOnly refresh-token cookie), enabling client-side
 * reads without an extra round trip.
 *
 * **Auth boundary**: if `/auth/me` returns 401 (token expired, cookie
 * cleared, etc.) we trigger a redirect to `/sign-in` so the user isn't
 * stranded on a protected page making failing API calls. Middleware
 * handles the same case on navigation; this covers the "already on page,
 * lost auth mid-session" case.
 */

import * as React from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { authApi, ApiClientError, type SessionUser } from '@/features/auth/api/client';
import { clearTokens } from '@/features/auth/api/token-store';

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

/** Paths that should NEVER trigger a redirect-to-sign-in on auth failure. */
const PUBLIC_PATH_PREFIXES = [
  '/sign-in',
  '/sign-up',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
  '/sent-success',
  '/oauth-success',
  '/pricing',
  '/terms',
  '/privacy',
  '/contact',
  '/features',
  '/security',
];

function isPublicPath(pathname: string | null): boolean {
  if (!pathname || pathname === '/') return true;
  return PUBLIC_PATH_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
}

export function useSession(): UseSessionResult {
  const router = useRouter();
  const pathname = usePathname();
  const query = useQuery<SessionUser, Error>({
    queryKey: ['auth', 'me'],
    queryFn: () => authApi.me(),
    retry: false,
    staleTime: 60_000,
  });

  // Auth-boundary guard. If /me returned 401 / UNAUTHENTICATED and we're
  // on a non-public page, the user's session is gone — clear any local
  // token remnants and push them to /sign-in with a `next` param so they
  // return to where they were after re-auth. Middleware handles this on
  // navigation; this hook handles the "already on the page, just lost
  // auth" case (e.g. user wiped cookies via DevTools).
  React.useEffect(() => {
    if (!query.isError || !query.error) return;
    const err = query.error;
    const isUnauthorized =
      err instanceof ApiClientError &&
      (err.code === 'UNAUTHENTICATED' ||
        err.code === 'HTTP_401' ||
        err.message.includes('HTTP 401'));
    if (!isUnauthorized) return;
    if (isPublicPath(pathname)) return;
    clearTokens();
    const next = pathname ?? '/dashboard';
    router.replace(`/sign-in?next=${encodeURIComponent(next)}`);
  }, [query.isError, query.error, pathname, router]);

  // Defer document.cookie read to post-mount so SSR + first client paint
  // agree (React 19 hydration error #418 otherwise).
  const [cookieWs, setCookieWs] = React.useState<string | null>(null);
  React.useEffect(() => {
    setCookieWs(readWorkspaceCookie());
  }, []);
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
