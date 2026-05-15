'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/shared/lib/utils';

interface Props {
  /** Where to redirect after a successful sign-in. */
  next?: string;
  label?: string;
  className?: string;
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
      <path
        d="M21.6 12.227c0-.709-.064-1.39-.182-2.045H12v3.868h5.382a4.6 4.6 0 0 1-1.995 3.018v2.51h3.227c1.886-1.736 2.986-4.295 2.986-7.351Z"
        fill="#4285F4"
      />
      <path
        d="M12 22c2.7 0 4.964-.895 6.614-2.422l-3.227-2.51c-.895.6-2.04.955-3.387.955-2.605 0-4.81-1.759-5.595-4.122H3.067v2.59A9.996 9.996 0 0 0 12 22Z"
        fill="#34A853"
      />
      <path
        d="M6.405 13.9a5.997 5.997 0 0 1 0-3.8V7.51H3.067a10.001 10.001 0 0 0 0 8.98l3.338-2.59Z"
        fill="#FBBC05"
      />
      <path
        d="M12 5.977c1.468 0 2.786.505 3.823 1.495l2.866-2.866C16.96 2.99 14.695 2 12 2 8.107 2 4.74 4.235 3.067 7.51l3.338 2.59C7.19 7.736 9.395 5.977 12 5.977Z"
        fill="#EA4335"
      />
    </svg>
  );
}

/**
 * Click → API `GET /api/auth/oauth/google?next=...` → Google consent →
 * `GET /api/auth/oauth/google/callback` → `/oauth-success#access_token=...`
 *
 * Top-level navigation must reach the API directly. On the dev :3000 port
 * we route to :4000 explicitly; via Caddy :80 the relative /api/* works.
 */
export function GoogleOAuthButton({ next, label = 'Continue with Google', className }: Props) {
  const handleClick = React.useCallback(() => {
    if (typeof window === 'undefined') return;
    const isDirectDevWeb = window.location.port === '3000';
    const base = isDirectDevWeb
      ? `${window.location.protocol}//${window.location.hostname}:4000`
      : '';
    const qs = next ? `?next=${encodeURIComponent(next)}` : '';
    window.location.href = `${base}/api/auth/oauth/google${qs}`;
  }, [next]);

  return (
    <Button
      type="button"
      variant="outline"
      onClick={handleClick}
      className={cn('w-full justify-center gap-3 font-medium', className)}
    >
      <GoogleIcon />
      <span>{label}</span>
    </Button>
  );
}
