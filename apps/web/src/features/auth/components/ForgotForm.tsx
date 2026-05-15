'use client';

/**
 * Forgot-password request form.
 *
 * Submits the email; on success, render a success state asking the user to
 * check their inbox. Never reveal whether the account exists — keep the
 * success copy identical regardless of backend outcome.
 */

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { FormField } from './FormField';
import { forgotSchema, type ForgotInput } from '@/features/auth/api/client';
import { useForgotPassword } from '@/features/auth/hooks/use-auth';
import { zodResolver } from './zod-resolver';

export function ForgotForm() {
  const router = useRouter();
  const forgot = useForgotPassword();
  const t = useTranslations('auth');
  const tErrors = useTranslations('errors');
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
      router.push(
        `/sent-success?email=${encodeURIComponent(values.email)}&reason=reset`,
      );
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : tErrors('generic'));
    }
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
        label={t('email_label')}
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        hint={t('forgot_hint')}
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
        {isSubmitting || forgot.isPending ? t('sending') : t('send_reset_link')}
      </Button>
    </form>
  );
}
