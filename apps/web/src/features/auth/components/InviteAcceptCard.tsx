'use client';

/**
 * Invite acceptance card.
 *
 * Reads invite metadata, then branches:
 *   - Logged-in user (matches invite email) → 1-click accept
 *   - Anonymous → mini-signup (name + password) using the invite email
 * Status states (`expired`, `revoked`, `accepted`) render an explicit error
 * card — no silent fallback.
 */

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { FormField } from './FormField';
import { PasswordStrengthMeter } from './PasswordStrengthMeter';
import { GoogleOAuthButton } from './GoogleOAuthButton';
import { authApi, type InvitePreview } from '@/features/auth/api/client';
import {
  useAcceptInviteExisting,
  useAcceptInviteNew,
} from '@/features/auth/hooks/use-auth';
import { useSession } from '@/features/auth/hooks/use-session';
import { zodResolver } from './zod-resolver';

interface Props {
  token: string;
}

const ROLE_LABELS: Record<InvitePreview['role'], string> = {
  workspace_admin: 'Admin',
  workspace_reviewer: 'Reviewer',
  workspace_member: 'Member',
};

const newAccountSchema = z
  .object({
    name: z.string().min(2, 'Enter your full name').max(80),
    password: z
      .string()
      .min(12, 'At least 12 characters')
      .regex(/[A-Z]/, 'Must contain an uppercase letter')
      .regex(/[a-z]/, 'Must contain a lowercase letter')
      .regex(/[0-9]/, 'Must contain a number'),
    confirmPassword: z.string(),
  })
  .refine(
    (d: { password: string; confirmPassword: string }) => d.password === d.confirmPassword,
    { message: 'Passwords do not match', path: ['confirmPassword'] },
  );
type NewAccountInput = z.infer<typeof newAccountSchema>;

export function InviteAcceptCard({ token }: Props) {
  const router = useRouter();
  const session = useSession();
  const inviteQuery = useQuery<InvitePreview, Error>({
    queryKey: ['invite', token],
    queryFn: () => authApi.getInvite(token),
    retry: false,
  });
  const acceptExisting = useAcceptInviteExisting();
  const acceptNew = useAcceptInviteNew();
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<NewAccountInput>({
    resolver: zodResolver(newAccountSchema),
    defaultValues: { name: '', password: '', confirmPassword: '' },
    mode: 'onBlur',
  });
  const password = watch('password') ?? '';

  if (inviteQuery.isLoading) {
    return <p className="text-sm text-muted-foreground">Loading invite…</p>;
  }
  if (inviteQuery.isError || !inviteQuery.data) {
    return (
      <div className="rounded-md border border-destructive/30 bg-destructive/5 p-4">
        <p className="text-sm font-medium text-destructive">This invite is not valid.</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {inviteQuery.error?.message ?? 'The link may be malformed or expired.'}
        </p>
        <Button asChild className="mt-3" variant="outline">
          <Link href="/sign-in">Go to sign in</Link>
        </Button>
      </div>
    );
  }

  const invite = inviteQuery.data;

  if (invite.status !== 'pending') {
    const reason =
      invite.status === 'expired'
        ? 'This invite has expired. Ask your admin to send a new one.'
        : invite.status === 'revoked'
          ? 'This invite was revoked by an admin.'
          : 'This invite has already been accepted. Sign in instead.';
    return (
      <div className="rounded-md border border-warning/30 bg-warning/5 p-4">
        <p className="text-sm font-medium text-foreground">{reason}</p>
        <Button asChild className="mt-3" variant="outline">
          <Link href="/sign-in">Continue to sign in</Link>
        </Button>
      </div>
    );
  }

  async function handleAcceptExisting() {
    setSubmitError(null);
    try {
      const { workspaceId } = await acceptExisting.mutateAsync(token);
      router.push(`/dashboard?ws=${encodeURIComponent(workspaceId)}`);
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Could not accept invite');
    }
  }

  async function handleAcceptNew(values: NewAccountInput) {
    setSubmitError(null);
    try {
      const { workspaceId } = await acceptNew.mutateAsync({
        token,
        password: values.password,
        name: values.name,
      });
      router.push(`/dashboard?ws=${encodeURIComponent(workspaceId)}`);
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Could not create account');
    }
  }

  // Logged in but with a different email → ask to switch accounts.
  const emailMismatch = session.user && session.user.email !== invite.email;

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-md border border-border bg-card p-4">
        <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
          You're invited
        </p>
        <h2 className="mt-1 text-xl font-semibold text-foreground">
          Join <span className="text-primary">{invite.workspaceName}</span>
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          <span className="font-medium text-foreground">{invite.invitedBy}</span> invited{' '}
          <span className="font-mono">{invite.email}</span> as{' '}
          <span className="font-medium text-foreground">{ROLE_LABELS[invite.role]}</span>.
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Expires {new Date(invite.expiresAt).toLocaleDateString()}
        </p>
      </div>

      {emailMismatch ? (
        <div className="rounded-md border border-warning/30 bg-warning/5 p-3 text-sm">
          You're signed in as <span className="font-mono">{session.user!.email}</span>. This
          invite is for <span className="font-mono">{invite.email}</span>. Sign out and use the
          correct account, or accept anyway to add this workspace to your current account.
          <div className="mt-3 flex gap-2">
            <Button onClick={handleAcceptExisting} disabled={acceptExisting.isPending}>
              {acceptExisting.isPending ? 'Joining…' : 'Accept anyway'}
            </Button>
            <Button asChild variant="outline">
              <Link href="/sign-in">Switch account</Link>
            </Button>
          </div>
        </div>
      ) : session.user ? (
        <Button onClick={handleAcceptExisting} size="lg" disabled={acceptExisting.isPending}>
          {acceptExisting.isPending
            ? 'Joining…'
            : `Accept and open ${invite.workspaceName}`}
        </Button>
      ) : (
        <form onSubmit={handleSubmit(handleAcceptNew)} noValidate className="flex flex-col gap-4">
          <GoogleOAuthButton label="Continue with Google" next={`/invite/${token}`} />
          <div className="relative flex items-center gap-4 py-1" aria-hidden>
            <div className="h-px flex-1 bg-border" />
            <span className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
              or create a password
            </span>
            <div className="h-px flex-1 bg-border" />
          </div>
          <FormField
            id="invite-name"
            label="Full name"
            autoComplete="name"
            required
            {...register('name')}
            error={errors.name?.message}
          />
          <FormField
            id="invite-password"
            label="Password"
            type="password"
            autoComplete="new-password"
            required
            {...register('password')}
            error={errors.password?.message}
          />
          <PasswordStrengthMeter value={password} />
          <FormField
            id="invite-confirm"
            label="Confirm password"
            type="password"
            autoComplete="new-password"
            required
            {...register('confirmPassword')}
            error={errors.confirmPassword?.message}
          />
          <Button type="submit" size="lg" disabled={isSubmitting || acceptNew.isPending}>
            {isSubmitting || acceptNew.isPending
              ? 'Creating account…'
              : `Accept and join ${invite.workspaceName}`}
          </Button>
          <p className="text-center text-xs text-muted-foreground">
            Already have an account?{' '}
            <Link
              href={`/sign-in?next=${encodeURIComponent(`/invite/${token}`)}`}
              className="text-primary underline-offset-4 hover:underline"
            >
              Sign in
            </Link>
          </p>
        </form>
      )}

      {submitError ? (
        <p
          role="alert"
          className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
        >
          {submitError}
        </p>
      ) : null}
    </div>
  );
}
