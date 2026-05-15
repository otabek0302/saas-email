'use client';

/**
 * Change password — reuses the existing PasswordChangeForm.
 */

import * as React from 'react';
import { PasswordChangeForm } from '@/features/auth/components/PasswordChangeForm';

export default function ProfilePasswordPage() {
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold text-foreground">Change password</h2>
        <p className="text-sm text-muted-foreground">
          Enter your current password and choose a new one. For security, you may be
          signed out of other devices.
        </p>
      </div>
      <PasswordChangeForm />
    </div>
  );
}
