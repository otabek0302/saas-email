'use client';

/**
 * Read-only profile overview. Reads the session from `useSession()`
 * (the layout already guards against unauthenticated state).
 */

import * as React from 'react';
import Link from 'next/link';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { useSession } from '@/features/auth/hooks/use-session';
import type { SessionUser } from '@/features/auth/api/client';

interface MaybeCreated {
  readonly createdAt?: string | null;
}

function fullName(user: SessionUser): string {
  const parts = [user.firstName, user.lastName].filter((p) => p && p.trim().length > 0);
  return parts.length > 0 ? parts.join(' ') : user.email;
}

function initials(user: SessionUser): string {
  const first = user.firstName?.[0] ?? '';
  const last = user.lastName?.[0] ?? '';
  const combined = `${first}${last}`.trim().toUpperCase();
  if (combined.length > 0) return combined;
  return (user.email?.[0] ?? '?').toUpperCase();
}

function formatMemberSince(value: string | null | undefined): string {
  if (!value) return 'Not available';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not available';
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

interface RowProps {
  readonly label: string;
  readonly children: React.ReactNode;
}

function Row({ label, children }: RowProps) {
  return (
    <div className="grid grid-cols-1 gap-1 border-b border-border/60 py-3 last:border-b-0 sm:grid-cols-3 sm:gap-4">
      <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </dt>
      <dd className="text-sm text-foreground sm:col-span-2">{children}</dd>
    </div>
  );
}

export default function ProfileViewPage() {
  const session = useSession();
  const user = session.user;
  if (!user) return null;

  const memberSince = formatMemberSince((user as SessionUser & MaybeCreated).createdAt);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <Avatar className="h-16 w-16">
            <AvatarFallback className="text-base font-semibold">
              {initials(user)}
            </AvatarFallback>
          </Avatar>
          <div>
            <h2 className="text-lg font-semibold text-foreground">{fullName(user)}</h2>
            <p className="text-sm text-muted-foreground">{user.email}</p>
          </div>
        </div>
        <Button asChild variant="outline">
          <Link href="/profile/edit">Edit profile</Link>
        </Button>
      </div>

      <dl>
        <Row label="Full name">{fullName(user)}</Row>
        <Row label="Email">
          {user.email}
          <span
            className={
              user.emailVerified
                ? 'ml-2 inline-flex items-center rounded-full bg-success/10 px-2 py-0.5 text-xs font-medium text-success'
                : 'ml-2 inline-flex items-center rounded-full bg-warning/10 px-2 py-0.5 text-xs font-medium text-warning'
            }
          >
            {user.emailVerified ? 'Verified' : 'Unverified'}
          </span>
        </Row>
        <Row label="Language">{user.locale || '—'}</Row>
        <Row label="Timezone">{user.timezone || '—'}</Row>
        <Row label="Two-factor auth">
          <span
            className={
              user.twoFactorEnabled
                ? 'inline-flex items-center rounded-full bg-success/10 px-2 py-0.5 text-xs font-medium text-success'
                : 'inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground'
            }
          >
            {user.twoFactorEnabled ? 'Enabled' : 'Disabled'}
          </span>
        </Row>
        <Row label="Member since">{memberSince}</Row>
      </dl>
    </div>
  );
}
