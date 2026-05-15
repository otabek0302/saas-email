'use client';

/**
 * Security — 2FA enroll/regen + active sessions placeholder + sign-out-everywhere.
 *
 * Reuses TwoFactorOverview for the 2FA surface. There is currently no
 * `listSessions` endpoint on the auth client; we expose a "Sign out of all
 * devices" CTA backed by `useSignout()` (the same mutation `/auth/signout`),
 * which the backend treats as a global revocation per security policy.
 */

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { TwoFactorOverview } from '@/features/auth/components/TwoFactorOverview';
import { useSession } from '@/features/auth/hooks/use-session';
import { useSignout } from '@/features/auth/hooks/use-auth';

export default function ProfileSecurityPage() {
  const session = useSession();
  const router = useRouter();
  const signout = useSignout();
  const [signoutError, setSignoutError] = React.useState<string | null>(null);

  if (!session.user) return null;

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
      <section className="flex flex-col gap-4">
        <div>
          <h2 className="text-lg font-semibold text-foreground">Two-factor authentication</h2>
          <p className="text-sm text-muted-foreground">
            Add a second verification step to your sign-in.
          </p>
        </div>
        <TwoFactorOverview user={session.user} />
      </section>

      <section className="flex flex-col gap-3 border-t border-border pt-6">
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
