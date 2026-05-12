'use client';

/**
 * Password change settings (TASK-014).
 */

import { AuthPageProviders } from '@/features/auth/components/AuthPageProviders';
import { SettingsShell } from '@/features/auth/components/SettingsShell';
import { PasswordChangeForm } from '@/features/auth/components/PasswordChangeForm';

export default function PasswordPage() {
  return (
    <AuthPageProviders>
      <SettingsShell
        title="Password"
        description="Change your password. We'll sign you out of other sessions after a successful change."
        breadcrumb={[
          { href: '/app', label: 'App' },
          { href: '/settings', label: 'Settings' },
          { label: 'Password' },
        ]}
      >
        <PasswordChangeForm />
      </SettingsShell>
    </AuthPageProviders>
  );
}
