'use client';

/**
 * Two-factor authentication settings landing.
 *
 * - Disabled → CTA to enroll
 * - Enabled  → regenerate backup codes / disable
 */

import { AuthPageProviders } from '@/features/auth/components/AuthPageProviders';
import { SettingsPageShell } from '../_components/settings-page-shell';
import { TwoFactorOverview } from '@/features/auth/components/TwoFactorOverview';
import { useSession } from '@/features/auth/hooks/use-session';

function Inner() {
  const session = useSession();
  return (
    <SettingsPageShell
      title="Two-factor authentication"
      description="Protect your account with a second sign-in step."
      breadcrumb={[
        { href: '/dashboard', label: 'Dashboard' },
        { href: '/settings', label: 'Settings' },
        { label: '2FA' },
      ]}
    >
      {session.isLoading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : session.user ? (
        <TwoFactorOverview user={session.user} />
      ) : (
        <p className="text-sm text-destructive">
          Could not load your account. Try signing in again.
        </p>
      )}
    </SettingsPageShell>
  );
}

export default function TwoFactorSettingsPage() {
  return (
    <AuthPageProviders>
      <Inner />
    </AuthPageProviders>
  );
}
