'use client';

/**
 * Change-password form (TASK-014).
 *
 * Three fields: current, new, confirm. Backend re-verifies the current
 * password and may step-up to 2FA prompt — we surface server errors directly.
 * On success: signs the user out everywhere (per security policy) — we show
 * the success state and let them re-sign-in.
 */

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { FormField } from './FormField';
import { PasswordStrengthMeter } from './PasswordStrengthMeter';
import { passwordChangeSchema, type PasswordChangeInput } from '@/features/auth/api/client';
import { useChangePassword, useSignout } from '@/features/auth/hooks/use-auth';
import { zodResolver } from './zod-resolver';

export function PasswordChangeForm() {
  const router = useRouter();
  const change = useChangePassword();
  const signout = useSignout();
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState(false);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<PasswordChangeInput>({
    resolver: zodResolver(passwordChangeSchema),
    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    },
    mode: 'onBlur',
  });

  const newPassword = watch('newPassword') ?? '';

  async function onSubmit(values: PasswordChangeInput) {
    setSubmitError(null);
    try {
      await change.mutateAsync(values);
      setDone(true);
      reset();
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Could not change password');
    }
  }

  async function signOutEverywhere() {
    try {
      await signout.mutateAsync();
    } finally {
      router.push('/sign-in');
    }
  }

  if (done) {
    return (
      <div className="flex flex-col gap-3 rounded-md border border-success/30 bg-success/5 p-4">
        <p className="text-sm font-medium text-foreground">Password updated.</p>
        <p className="text-xs text-muted-foreground">
          For your security, sign out of all sessions and sign back in.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={signOutEverywhere}>Sign out everywhere</Button>
          <Button variant="outline" onClick={() => setDone(false)}>
            Stay signed in
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
      <FormField
        id="pwd-current"
        label="Current password"
        type="password"
        autoComplete="current-password"
        required
        {...register('currentPassword')}
        error={errors.currentPassword?.message}
      />
      <FormField
        id="pwd-new"
        label="New password"
        type="password"
        autoComplete="new-password"
        required
        {...register('newPassword')}
        error={errors.newPassword?.message}
      />
      <PasswordStrengthMeter value={newPassword} />
      <FormField
        id="pwd-confirm"
        label="Confirm new password"
        type="password"
        autoComplete="new-password"
        required
        {...register('confirmPassword')}
        error={errors.confirmPassword?.message}
      />

      {submitError ? (
        <p
          role="alert"
          className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
        >
          {submitError}
        </p>
      ) : null}

      <div className="flex justify-end">
        <Button type="submit" disabled={!isDirty || isSubmitting || change.isPending}>
          {isSubmitting || change.isPending ? 'Updating…' : 'Update password'}
        </Button>
      </div>
    </form>
  );
}
