'use client';

/**
 * OAuth landing page.
 *
 * Google's callback (handled by the API) redirects here with tokens in
 * the URL fragment:
 *   /oauth-success#access_token=...&refresh_token=...&next=/dashboard
 *
 * Fragments are not sent to servers, so the tokens reach this client
 * page intact and never appear in any access log. Once stored, we
 * replace history (so the URL no longer leaks tokens) and redirect to
 * the requested `next` route.
 */

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { setTokens } from '@/features/auth/api/token-store';
import { preconnectGmailForSignedInGoogleUser } from '@/features/accounts/api/client';

function parseHash(hash: string): Record<string, string> {
  const trimmed = hash.startsWith('#') ? hash.slice(1) : hash;
  if (!trimmed) return {};
  const out: Record<string, string> = {};
  for (const part of trimmed.split('&')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const key = decodeURIComponent(part.slice(0, eq));
    const value = decodeURIComponent(part.slice(eq + 1));
    out[key] = value;
  }
  return out;
}

export default function OAuthSuccessPage() {
  const router = useRouter();
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = parseHash(window.location.hash);
    const accessToken = params['access_token'];
    const refreshToken = params['refresh_token'];
    const next = params['next'] ?? '/dashboard';

    if (!accessToken || !refreshToken) {
      setError('Missing tokens. Please sign in again.');
      return;
    }

    setTokens({ accessToken, refreshToken });

    // The Google OAuth user has proven ownership of their Gmail address.
    // Pre-seed the integrations list with a Gmail entry tied to that
    // address. It starts in `reauth_required` state — they still need to
    // grant the read scope before sync runs, but the mailbox is "claimed"
    // so they don't see an empty list right after signup.
    try {
      const payload = accessToken.split('.')[1];
      if (payload) {
        const claims = JSON.parse(
          atob(payload.replace(/-/g, '+').replace(/_/g, '/')),
        ) as { email?: string };
        if (typeof claims.email === 'string' && claims.email.endsWith('@gmail.com')) {
          preconnectGmailForSignedInGoogleUser(claims.email);
        }
      }
    } catch {
      // best-effort — never block sign-in on this
    }

    // Strip the hash so tokens are no longer in the visible URL.
    window.history.replaceState(null, '', window.location.pathname);

    const safeNext = next.startsWith('/') ? next : '/dashboard';
    router.replace(safeNext);
  }, [router]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-8">
      <div className="w-full max-w-sm rounded-lg border bg-card p-6 text-center">
        {error ? (
          <>
            <h1 className="text-base font-semibold text-destructive">Sign-in failed</h1>
            <p className="mt-2 text-sm text-muted-foreground">{error}</p>
            <a
              href="/sign-in"
              className="mt-4 inline-block text-sm font-medium text-foreground underline-offset-4 hover:underline"
            >
              Back to sign-in
            </a>
          </>
        ) : (
          <>
            <h1 className="text-base font-semibold">Signing you in…</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              One moment while we finish setting up your session.
            </p>
          </>
        )}
      </div>
    </main>
  );
}
