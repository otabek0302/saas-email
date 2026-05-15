'use client';

/**
 * Password change settings.
 */

import { AuthPageProviders } from '@/features/auth/components/AuthPageProviders';
import { SettingsPageShell } from '../_components/settings-page-shell';
import { PasswordChangeForm } from '@/features/auth/components/PasswordChangeForm';

export default function PasswordPage() {
  return (
    <AuthPageProviders>
      <SettingsPageShell
        title="Password"
        description="Change your password. We'll sign you out of other sessions after a successful change."
        breadcrumb={[
          { href: '/dashboard', label: 'Dashboard' },
          { href: '/settings', label: 'Settings' },
          { label: 'Password' },
        ]}
      >
        <PasswordChangeForm />
      </SettingsPageShell>
    </AuthPageProviders>
  );
}
