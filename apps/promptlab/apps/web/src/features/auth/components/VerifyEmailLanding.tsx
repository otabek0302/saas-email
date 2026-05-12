'use client';

/**
 * Email-verification landing (TASK-013).
 *
 * Two modes:
 *  1. Token present (`?token=...`)  → call /auth/verify-email, show success/error
 *  2. Token absent                  → "Check your inbox" state with Resend CTA
 *
 * On success we route to /signin; the user's session is not auto-created
 * (that's a signup deliberate choice — separate verification from login).
 */

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { useResendVerification, useVerifyEmail } from '@/features/auth/hooks/use-auth';

interface Props {
  token: string | null;
  email: string | null;
}

export function VerifyEmailLanding({ token, email }: Props) {
  const router = useRouter();
  const verify = useVerifyEmail();
  const resend = useResendVerification();
  const [status, setStatus] = React.useState<'idle' | 'verifying' | 'verified' | 'failed'>('idle');
  const [resendStatus, setResendStatus] = React.useState<'idle' | 'sent' | 'failed'>('idle');
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  // Auto-verify when a token is present (avoid double-fire in dev StrictMode)
  const fired = React.useRef(false);
  React.useEffect(() => {
    if (!token || fired.current) return;
    fired.current = true;
    setStatus('verifying');
    verify
      .mutateAsync(token)
      .then(() => {
        setStatus('verified');
        setTimeout(() => router.push('/sign-in'), 1800);
      })
      .catch((e: Error) => {
        setStatus('failed');
        setErrorMsg(e.message);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  async function handleResend() {
    if (!email) return;
    setResendStatus('idle');
    try {
      await resend.mutateAsync(email);
      setResendStatus('sent');
    } catch {
      setResendStatus('failed');
    }
  }

  if (token) {
    if (status === 'verifying' || status === 'idle') {
      return (
        <div role="status" aria-live="polite" className="flex flex-col gap-2 text-sm">
          <p className="text-foreground font-medium">Verifying your email…</p>
          <p className="text-muted-foreground">This usually takes a second.</p>
        </div>
      );
    }
    if (status === 'verified') {
      return (
        <div className="flex flex-col gap-3 rounded-md border border-success/30 bg-success/5 p-4">
          <p className="text-sm font-medium text-foreground">
            Email verified. Redirecting you to sign in…
          </p>
          <Button asChild variant="outline">
            <Link href="/sign-in">Continue to sign in</Link>
          </Button>
        </div>
      );
    }
    return (
      <div className="flex flex-col gap-3 rounded-md border border-destructive/30 bg-destructive/5 p-4">
        <p className="text-sm font-medium text-destructive">Could not verify email.</p>
        <p className="text-xs text-muted-foreground">{errorMsg ?? 'Link may have expired.'}</p>
        {email ? (
          <Button onClick={handleResend} disabled={resend.isPending}>
            {resend.isPending ? 'Sending…' : 'Resend verification email'}
          </Button>
        ) : (
          <Button asChild variant="outline">
            <Link href="/sign-in">Back to sign in</Link>
          </Button>
        )}
      </div>
    );
  }

  // No token — instructional state
  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-md border border-border bg-card p-4">
        <p className="text-sm font-medium text-foreground">Check your inbox.</p>
        <p className="mt-1 text-sm text-muted-foreground">
          We sent a verification link to{' '}
          <span className="font-mono text-foreground">{email ?? 'your email'}</span>. Click it to
          activate your account.
        </p>
        <p className="mt-3 text-xs text-muted-foreground">
          Didn't see it? Check spam. The link expires in 24 hours.
        </p>
      </div>

      {email ? (
        <Button onClick={handleResend} variant="outline" disabled={resend.isPending}>
          {resend.isPending ? 'Sending…' : 'Resend verification email'}
        </Button>
      ) : null}
      {resendStatus === 'sent' ? (
        <p className="text-xs text-success" role="status">A new email is on the way.</p>
      ) : null}
      {resendStatus === 'failed' ? (
        <p className="text-xs text-destructive" role="alert">
          Could not resend. Try again in a minute.
        </p>
      ) : null}

      <Link
        href="/sign-in"
        className="text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
      >
        ← Back to sign in
      </Link>
    </div>
  );
}
