'use client';

/**
 * 2FA enrollment wizard.
 *
 * Three-step flow: start → verify → backup codes. Implemented inside
 * `TotpEnroll`; this page just wraps the shell.
 */

import { AuthPageProviders } from '@/features/auth/components/AuthPageProviders';
import { SettingsPageShell } from '../../_components/settings-page-shell';
import { TotpEnroll } from '@/features/auth/components/TotpEnroll';

export default function TwoFactorSetupPage() {
  return (
    <AuthPageProviders>
      <SettingsPageShell
        title="Set up two-factor authentication"
        description="Scan a QR with your authenticator app, then confirm with a 6-digit code."
        breadcrumb={[
          { href: '/dashboard', label: 'Dashboard' },
          { href: '/settings', label: 'Settings' },
          { href: '/settings/2fa', label: '2FA' },
          { label: 'Set up' },
        ]}
      >
        <TotpEnroll />
      </SettingsPageShell>
    </AuthPageProviders>
  );
}
