'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from '@/features/auth/hooks/use-session';

/**
 * Client-side admin role gate. The middleware is the primary authority
 * for `/admin/*` access — this gate is a defence-in-depth second layer
 * for the brief client window where a session might be stale.
 *
 * If the session loads and the user is not an admin we bounce them
 * back to the workspace dashboard. Children render only once a role
 * check has succeeded.
 */

export type AdminRole = 'ADMIN' | 'SUPER_ADMIN';

interface SessionUserMaybeRole {
  role?: 'USER' | 'ADMIN' | 'SUPER_ADMIN';
}

export interface AdminRoleGateProps {
  required?: AdminRole;
  children: (ctx: { role: AdminRole }) => React.ReactNode;
}

export function AdminRoleGate({
  required = 'ADMIN',
  children,
}: AdminRoleGateProps): React.JSX.Element {
  const router = useRouter();
  const { user, isLoading } = useSession();

  // SessionUser does not currently carry a `role` field on the web side,
  // so we read it through a structural cast. The middleware is the
  // authoritative gate; we treat a missing role as "needs bounce" only
  // once loading has settled.
  const role = (user as (typeof user & SessionUserMaybeRole) | null)?.role;
  const hasMinRole = role === 'ADMIN' || role === 'SUPER_ADMIN';
  const hasRequired = required === 'SUPER_ADMIN' ? role === 'SUPER_ADMIN' : hasMinRole;

  React.useEffect(() => {
    if (isLoading) return;
    if (!user) {
      router.replace('/sign-in');
      return;
    }
    if (!hasRequired) {
      router.replace('/dashboard');
    }
  }, [isLoading, user, hasRequired, router]);

  if (isLoading || !user || !hasRequired) {
    return (
      <div
        className="flex h-full w-full items-center justify-center p-8 text-sm text-muted-foreground"
        role="status"
        aria-live="polite"
      >
        Checking permissions…
      </div>
    );
  }

  return <>{children({ role: role as AdminRole })}</>;
}
