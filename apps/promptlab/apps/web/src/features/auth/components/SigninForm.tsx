'use client';

/**
 * Sign-in form (TASK-013).
 *
 * Email + password + optional "Remember me" + Forgot link + Google OAuth.
 * On success:
 *  - 2FA required → redirect to /signin/2fa with challengeToken in URL hash
 *  - else → redirect to ?next= or /app
 */

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { FormField } from './FormField';
import { GoogleOAuthButton } from './GoogleOAuthButton';
import { signinSchema, type SigninInput } from '@/features/auth/api/client';
import { useSignin } from '@/features/auth/hooks/use-auth';
import { zodResolver } from './zod-resolver';

interface Props {
  next?: string;
}

const DIVIDER = (
  <div className="relative flex items-center gap-4 py-1" aria-hidden>
    <div className="h-px flex-1 bg-border" />
    <span className="text-xs font-medium uppercase tracking-widest text-muted-foreground">or</span>
    <div className="h-px flex-1 bg-border" />
  </div>
);

export function SigninForm({ next }: Props) {
  const router = useRouter();
  const signin = useSignin();
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<SigninInput>({
    resolver: zodResolver(signinSchema),
    defaultValues: { email: '', password: '', rememberMe: false },
    mode: 'onBlur',
  });

  const rememberMe = watch('rememberMe');

  async function onSubmit(values: SigninInput) {
    setSubmitError(null);
    try {
      const res = await signin.mutateAsync(values);
      if ('totpRequired' in res && res.totpRequired) {
        const params = new URLSearchParams({ ct: res.challengeToken });
        if (next) params.set('next', next);
        router.push(`/sign-in/2fa?${params.toString()}`);
        return;
      }
      router.push(next && next.startsWith('/') ? next : '/app');
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Sign-in failed');
    }
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      className="flex flex-col gap-4"
      aria-describedby={submitError ? 'signin-error' : undefined}
    >
      <GoogleOAuthButton label="Continue with Google" {...(next ? { next } : {})} />
      {DIVIDER}

      <FormField
        id="signin-email"
        label="Email"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        {...register('email')}
        error={errors.email?.message}
      />
      <FormField
        id="signin-password"
        label="Password"
        type="password"
        autoComplete="current-password"
        required
        {...register('password')}
        error={errors.password?.message}
      />

      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Checkbox
            id="signin-remember"
            checked={Boolean(rememberMe)}
            onCheckedChange={(c) => setValue('rememberMe', c === true)}
          />
          <label htmlFor="signin-remember" className="text-sm text-muted-foreground select-none">
            Remember me for 30 days
          </label>
        </div>
        <Link
          href="/forgot-password"
          className="text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
        >
          Forgot password?
        </Link>
      </div>

      {submitError ? (
        <p
          id="signin-error"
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
        disabled={isSubmitting || signin.isPending}
      >
        {isSubmitting || signin.isPending ? 'Signing in…' : 'Sign in'}
      </Button>
    </form>
  );
}
