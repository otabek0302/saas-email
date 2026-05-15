'use client';

/**
 * Reset-password form.
 *
 * Requires a valid token from the URL `?token=...`. Renders an error
 * surface (with a "Request new link" CTA) when the token is missing.
 */

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { FormField } from './FormField';
import { PasswordStrengthMeter } from './PasswordStrengthMeter';
import { resetSchema, type ResetInput } from '@/features/auth/api/client';
import { useResetPassword } from '@/features/auth/hooks/use-auth';
import { zodResolver } from './zod-resolver';

interface Props {
  token: string | null;
}

export function ResetForm({ token }: Props) {
  const router = useRouter();
  const reset = useResetPassword();
  const t = useTranslations('auth');
  const tReset = useTranslations('reset_password');
  const tErrors = useTranslations('errors');
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState(false);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ResetInput>({
    resolver: zodResolver(resetSchema),
    defaultValues: { token: token ?? '', password: '', confirmPassword: '' },
    mode: 'onBlur',
  });

  const password = watch('password') ?? '';

  if (!token) {
    return (
      <div className="rounded-md border border-destructive/30 bg-destructive/5 p-4">
        <p className="text-sm font-medium text-destructive">{t('reset_missing_token')}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {t('reset_missing_hint')}
        </p>
        <Button asChild className="mt-3" variant="outline">
          <Link href="/forgot-password">{t('request_new_link')}</Link>
        </Button>
      </div>
    );
  }

  if (done) {
    return (
      <div className="flex flex-col gap-3 rounded-md border border-success/30 bg-success/5 p-4">
        <p className="text-sm font-medium text-foreground">
          {t('reset_success_title')}
        </p>
        <Button asChild>
          <Link href="/sign-in">{t('continue_to_signin')}</Link>
        </Button>
      </div>
    );
  }

  async function onSubmit(values: ResetInput) {
    setSubmitError(null);
    try {
      await reset.mutateAsync(values);
      setDone(true);
      toast.success(tReset('success_toast'));
      setTimeout(() => router.push('/sign-in'), 1500);
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : tErrors('generic'));
    }
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      className="flex flex-col gap-4"
      aria-describedby={submitError ? 'reset-error' : undefined}
    >
      <input type="hidden" {...register('token')} value={token} />
      <FormField
        id="reset-password"
        label={t('new_password')}
        type="password"
        autoComplete="new-password"
        required
        {...register('password')}
        error={errors.password?.message}
      />
      <PasswordStrengthMeter value={password} />
      <FormField
        id="reset-confirm"
        label={t('confirm_new_password')}
        type="password"
        autoComplete="new-password"
        required
        {...register('confirmPassword')}
        error={errors.confirmPassword?.message}
      />
      {submitError ? (
        <p
          id="reset-error"
          role="alert"
          className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
        >
          {submitError}
        </p>
      ) : null}
      <Button type="submit" size="lg" disabled={isSubmitting || reset.isPending}>
        {isSubmitting || reset.isPending ? t('updating') : t('set_new_password')}
      </Button>
    </form>
  );
}
