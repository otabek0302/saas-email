'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { BrandMark } from '@/shared/components/brand-mark';

const AUTH_ROUTES = [
  '/sign-in',
  '/sign-up',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
  '/invite',
];

const PUBLIC_NAV_LINKS = [
  { label: 'Features', href: '/features' },
  { label: 'Pricing', href: '/pricing' },
  { label: 'Security', href: '/security' },
] as const;

const ACCESS_COOKIE = 'promptlab_access_token';

function isAuthRoute(pathname: string | null): boolean {
  if (!pathname) return false;
  return AUTH_ROUTES.some((p) => pathname === p || pathname.startsWith(p + '/'));
}

/**
 * Read the access-token cookie synchronously on the client. Returns null on
 * SSR or when the cookie is missing/empty. This is intentionally a cheap
 * sniff — we do NOT decode or validate the JWT, just gate the nav swap.
 * The dashboard/middleware enforce the real auth check.
 */
function readAccessCookie(): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(
    new RegExp(`(?:^|;\\s*)${ACCESS_COOKIE}=([^;]+)`),
  );
  const value = match?.[1];
  if (!value) return null;
  try {
    const decoded = decodeURIComponent(value);
    return decoded.length > 0 ? decoded : null;
  } catch {
    return null;
  }
}

/**
 * Best-effort initials from the JWT subject claim — purely a UX nicety so
 * the avatar isn't a blank circle on first paint. The dashboard layout
 * fetches the real /me payload; we only need a label here.
 */
function readInitialsFromToken(token: string): string {
  try {
    const parts = token.split('.');
    if (parts.length < 2) return 'You';
    const payloadB64 = parts[1] ?? '';
    // base64url → base64
    const b64 = payloadB64.replace(/-/g, '+').replace(/_/g, '/');
    const json = typeof atob === 'function' ? atob(b64) : '';
    const claims = json ? (JSON.parse(json) as { name?: string; email?: string }) : {};
    const name = claims.name ?? claims.email ?? '';
    const parts2 = name.split(/[\s@.]/).filter(Boolean);
    const first = parts2[0]?.[0] ?? '';
    const last = parts2.length > 1 ? (parts2[parts2.length - 1]?.[0] ?? '') : '';
    return (first + last).toUpperCase() || 'You';
  } catch {
    return 'You';
  }
}

/**
 * Detect a client-side auth session by sniffing the non-HttpOnly access-token
 * cookie. We start with `null` so the SSR-rendered "Sign in / Get started"
 * markup matches the first client paint (no hydration mismatch). After mount
 * we read the cookie and swap if it's present.
 */
function useAuthSnapshot(): { isAuthed: boolean | null; initials: string } {
  const [snapshot, setSnapshot] = React.useState<{
    isAuthed: boolean | null;
    initials: string;
  }>({ isAuthed: null, initials: 'You' });

  React.useEffect(() => {
    const token = readAccessCookie();
    setSnapshot({
      isAuthed: Boolean(token),
      initials: token ? readInitialsFromToken(token) : 'You',
    });
  }, []);

  return snapshot;
}

export function PublicHeader() {
  const pathname = usePathname();
  const { isAuthed, initials } = useAuthSnapshot();

  if (isAuthRoute(pathname)) return null;

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border/60 bg-background/80 backdrop-blur">
      <div className="container mx-auto flex h-14 max-w-6xl items-center justify-between gap-6 px-4">
        <BrandMark />
        <nav aria-label="Marketing" className="hidden items-center gap-5 md:flex">
          {PUBLIC_NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          {isAuthed ? (
            <>
              <Button asChild size="sm">
                <Link href="/dashboard">Open dashboard</Link>
              </Button>
              <Link
                href="/profile/view"
                aria-label="Open profile"
                className="inline-flex items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                <Avatar className="h-8 w-8">
                  <AvatarFallback>{initials}</AvatarFallback>
                </Avatar>
              </Link>
            </>
          ) : (
            <>
              <Button asChild variant="ghost" size="sm">
                <Link href="/sign-in">Sign in</Link>
              </Button>
              <Button asChild size="sm">
                <Link href="/sign-up">Get started</Link>
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

export function PublicFooterShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (isAuthRoute(pathname)) return null;
  return <>{children}</>;
}
