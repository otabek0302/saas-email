'use client';

/**
 * Security — active sessions sign-out.
 *
 * 2FA was over-spec and has been removed. This page now only exposes a
 * "Sign out of all devices" CTA backed by `useSignout()` which the backend
 * treats as a global revocation.
 */

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { useSignout } from '@/features/auth/hooks/use-auth';

export default function ProfileSecurityPage() {
  const router = useRouter();
  const signout = useSignout();
  const [signoutError, setSignoutError] = React.useState<string | null>(null);

  async function handleSignOutEverywhere() {
    setSignoutError(null);
    try {
      await signout.mutateAsync();
      router.replace('/sign-in');
    } catch (e) {
      setSignoutError(e instanceof Error ? e.message : 'Could not sign out');
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <div>
          <h2 className="text-lg font-semibold text-foreground">Active sessions</h2>
          <p className="text-sm text-muted-foreground">
            Sign out of every device where you&apos;re currently signed in. You&apos;ll need to
            sign in again on each one.
          </p>
        </div>
        <div>
          <Button
            variant="destructive"
            onClick={handleSignOutEverywhere}
            disabled={signout.isPending}
          >
            {signout.isPending ? 'Signing out…' : 'Sign out of all devices'}
          </Button>
        </div>
        {signoutError ? (
          <p role="alert" className="text-sm text-destructive">
            {signoutError}
          </p>
        ) : null}
      </section>
    </div>
  );
}
