'use client';

/**
 * Signup form.
 *
 * Collects: name, email, password (×2 + strength meter), accept-terms.
 * Workspace name and mailbox connection are NOT collected here — a
 * default workspace is auto-created server-side, and the user picks a
 * mailbox provider later in Settings → Integrations.
 *
 * On success the backend returns `{ user, tokens }`. We persist the
 * token pair via the token-store and route to /verify-email?pending=1
 * so the user verifies their email FIRST. After successful verification
 * the verify-email page bounces them to /onboarding/plan. The plan picker
 * auto-bounces returning, already-onboarded users to /dashboard, so the
 * post-verify route is always safe to push to from a fresh signup.
 */

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { FormField } from './FormField';
import { PasswordStrengthMeter } from './PasswordStrengthMeter';
import { GoogleOAuthButton } from './GoogleOAuthButton';
import { ApiClientError, signupSchema, type SignupInput } from '@/features/auth/api/client';
import { useSignup } from '@/features/auth/hooks/use-auth';
import { setTokens } from '@/features/auth/api/token-store';
import { zodResolver } from './zod-resolver';

function Divider({ label }: { label: string }) {
  return (
    <div className="relative flex items-center gap-4 py-1" aria-hidden>
      <div className="h-px flex-1 bg-border" />
      <span className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
        {label}
      </span>
      <div className="h-px flex-1 bg-border" />
    </div>
  );
}

export function SignupForm() {
  const router = useRouter();
  const signup = useSignup();
  const t = useTranslations('auth');
  const tErrors = useTranslations('errors');
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<SignupInput>({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      email: '',
      password: '',
      confirmPassword: '',
      acceptTerms: false as unknown as true, // RHF default; coerced by zod
    },
    mode: 'onBlur',
  });

  const password = watch('password') ?? '';
  const acceptTerms = watch('acceptTerms');

  async function onSubmit(values: SignupInput) {
    setSubmitError(null);
    try {
      const res = await signup.mutateAsync(values);
      if (res.tokens) {
        setTokens(res.tokens);
      }
      router.push(`/verify-email?email=${encodeURIComponent(values.email)}&pending=1`);
    } catch (e) {
      // Show every error inline (red banner above the submit button), no
      // navigation away from the page. Includes EMAIL_TAKEN — the user can
      // see the message and click "Sign in" themselves.
      if (e instanceof ApiClientError && e.code === 'EMAIL_TAKEN') {
        setSubmitError(tErrors('email_taken'));
        return;
      }
      setSubmitError(e instanceof Error ? e.message : tErrors('generic'));
    }
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      className="flex flex-col gap-4"
      aria-describedby={submitError ? 'signup-error' : undefined}
    >
      <GoogleOAuthButton label={t('signup_with_google')} next="/onboarding/plan" />
      <Divider label={t('or_divider')} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FormField
          id="signup-first-name"
          label={t('first_name')}
          autoComplete="given-name"
          required
          {...register('firstName')}
          error={errors.firstName?.message}
        />
        <FormField
          id="signup-last-name"
          label={t('last_name')}
          autoComplete="family-name"
          required
          {...register('lastName')}
          error={errors.lastName?.message}
        />
      </div>
      <FormField
        id="signup-email"
        label={t('email_label')}
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        {...register('email')}
        error={errors.email?.message}
      />

      <div className="flex flex-col gap-2">
        <FormField
          id="signup-password"
          label={t('password_label')}
          type="password"
          autoComplete="new-password"
          required
          {...register('password')}
          error={errors.password?.message}
        />
        <PasswordStrengthMeter value={password} />
      </div>

      <FormField
        id="signup-confirm"
        label={t('confirm_password')}
        type="password"
        autoComplete="new-password"
        required
        {...register('confirmPassword')}
        error={errors.confirmPassword?.message}
      />

      <div className="flex items-start gap-2">
        <Checkbox
          id="signup-terms"
          checked={Boolean(acceptTerms)}
          onCheckedChange={(checked) =>
            setValue('acceptTerms', (checked === true) as true, {
              shouldValidate: true,
            })
          }
          aria-invalid={errors.acceptTerms ? true : undefined}
          aria-describedby={errors.acceptTerms ? 'signup-terms-error' : undefined}
        />
        <label htmlFor="signup-terms" className="text-sm text-muted-foreground select-none">
          {t('terms_accept_prefix')}{' '}
          <Link href="/terms" className="text-primary underline-offset-4 hover:underline">
            {t('terms_accept_link_terms')}
          </Link>{' '}
          {t('terms_accept_and')}{' '}
          <Link href="/privacy" className="text-primary underline-offset-4 hover:underline">
            {t('terms_accept_link_privacy')}
          </Link>
          .
        </label>
      </div>
      {errors.acceptTerms ? (
        <p id="signup-terms-error" role="alert" className="text-xs font-medium text-destructive">
          {errors.acceptTerms.message}
        </p>
      ) : null}

      {submitError ? (
        <p
          id="signup-error"
          role="alert"
          className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
        >
          {submitError}
        </p>
      ) : null}

      <Button
        type="submit"
        size="lg"
        className="w-full"
        disabled={isSubmitting || signup.isPending}
      >
        {isSubmitting || signup.isPending ? t('creating_account') : t('create_account')}
      </Button>
    </form>
  );
}
