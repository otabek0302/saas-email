'use client';

/**
 * Account profile settings (TASK-014).
 */

import * as React from 'react';
import { AuthPageProviders } from '@/features/auth/components/AuthPageProviders';
import { SettingsShell } from '@/features/auth/components/SettingsShell';
import { ProfileForm } from '@/features/auth/components/ProfileForm';
import { useSession } from '@/features/auth/hooks/use-session';

function ProfilePageInner() {
  const session = useSession();
  return (
    <SettingsShell
      title="Profile"
      description="Update your name, time zone, and notification preferences."
      breadcrumb={[
        { href: '/app', label: 'App' },
        { href: '/settings', label: 'Settings' },
        { label: 'Profile' },
      ]}
    >
      {session.isLoading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : session.user ? (
        <ProfileForm user={session.user} />
      ) : (
        <p className="text-sm text-destructive">
          Could not load profile. Try refreshing or signing in again.
        </p>
      )}
    </SettingsShell>
  );
}

export default function ProfilePage() {
  return (
    <AuthPageProviders>
      <ProfilePageInner />
    </AuthPageProviders>
  );
}
