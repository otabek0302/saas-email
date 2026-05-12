'use client';

/**
 * Signup form (TASK-013).
 *
 * Collects: name, workspaceName, email, password (×2 + strength meter),
 * accept-terms checkbox. On success → redirect to /verify-email?email=...
 * because email verification is required before any product action.
 */

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { FormField } from './FormField';
import { PasswordStrengthMeter } from './PasswordStrengthMeter';
import { GoogleOAuthButton } from './GoogleOAuthButton';
import { signupSchema, type SignupInput } from '@/features/auth/api/client';
import { useSignup } from '@/features/auth/hooks/use-auth';
import { zodResolver } from './zod-resolver';

const DIVIDER = (
  <div className="relative flex items-center gap-4 py-1" aria-hidden>
    <div className="h-px flex-1 bg-border" />
    <span className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
      or
    </span>
    <div className="h-px flex-1 bg-border" />
  </div>
);

export function SignupForm() {
  const router = useRouter();
  const signup = useSignup();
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
      name: '',
      workspaceName: '',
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
      router.push(`/verify-email?email=${encodeURIComponent(res.email)}`);
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Sign-up failed');
    }
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      className="flex flex-col gap-4"
      aria-describedby={submitError ? 'signup-error' : undefined}
    >
      <GoogleOAuthButton label="Sign up with Google" next="/app" />
      {DIVIDER}

      <FormField
        id="signup-name"
        label="Full name"
        autoComplete="name"
        required
        {...register('name')}
        error={errors.name?.message}
      />
      <FormField
        id="signup-workspace"
        label="Workspace name"
        autoComplete="organization"
        hint="e.g. Acme Procurement — used in invites and exports"
        required
        {...register('workspaceName')}
        error={errors.workspaceName?.message}
      />
      <FormField
        id="signup-email"
        label="Work email"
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
          label="Password"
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
        label="Confirm password"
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
          I agree to the{' '}
          <Link href="/terms" className="text-primary underline-offset-4 hover:underline">
            Terms of Service
          </Link>{' '}
          and{' '}
          <Link href="/privacy" className="text-primary underline-offset-4 hover:underline">
            Privacy Policy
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
        {isSubmitting || signup.isPending ? 'Creating account…' : 'Create workspace'}
      </Button>
    </form>
  );
}
