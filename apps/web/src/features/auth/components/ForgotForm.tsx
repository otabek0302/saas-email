'use client';

/**
 * Forgot-password request form (TASK-013).
 *
 * Submits the email; on success, render a success state asking the user to
 * check their inbox. Never reveal whether the account exists — keep the
 * success copy identical regardless of backend outcome.
 */

import * as React from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { FormField } from './FormField';
import { forgotSchema, type ForgotInput } from '@/features/auth/api/client';
import { useForgotPassword } from '@/features/auth/hooks/use-auth';
import { zodResolver } from './zod-resolver';

export function ForgotForm() {
  const forgot = useForgotPassword();
  const [sent, setSent] = React.useState<string | null>(null);
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotInput>({
    resolver: zodResolver(forgotSchema),
    defaultValues: { email: '' },
    mode: 'onBlur',
  });

  async function onSubmit(values: ForgotInput) {
    setSubmitError(null);
    try {
      await forgot.mutateAsync(values);
      setSent(values.email);
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Unable to send reset link');
    }
  }

  if (sent) {
    return (
      <div
        role="status"
        className="flex flex-col gap-4 rounded-md border border-success/30 bg-success/5 p-4"
      >
        <p className="text-sm font-medium text-foreground">
          If an account exists for <span className="font-mono">{sent}</span>, we just sent
          a password-reset link. Check your inbox.
        </p>
        <p className="text-xs text-muted-foreground">
          The link expires in 60 minutes. Check spam if it's not in your inbox.
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button asChild variant="outline">
            <Link href="/sign-in">Back to sign in</Link>
          </Button>
          <Button variant="ghost" onClick={() => setSent(null)}>
            Use a different email
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      className="flex flex-col gap-4"
      aria-describedby={submitError ? 'forgot-error' : undefined}
    >
      <FormField
        id="forgot-email"
        label="Email"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        hint="We'll email you a one-time link to set a new password."
        {...register('email')}
        error={errors.email?.message}
      />
      {submitError ? (
        <p
          id="forgot-error"
          role="alert"
          className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
        >
          {submitError}
        </p>
      ) : null}
      <Button type="submit" size="lg" disabled={isSubmitting || forgot.isPending}>
        {isSubmitting || forgot.isPending ? 'Sending…' : 'Send reset link'}
      </Button>
    </form>
  );
}
