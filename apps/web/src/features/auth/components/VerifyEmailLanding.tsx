'use client';

/**
 * Email-verification landing.
 *
 * Two modes:
 *  1. Token present (`?token=...`)
 *     → POST /api/auth/email/verify. On success, persist any returned
 *       token pair (the JWT now has `email_verified: true`) and route
 *       to /onboarding/plan after a short success state.
 *  2. Token absent (`?email=foo&pending=1` or just `?email=foo`)
 *     → "Check your inbox" state with Resend / Change-email CTAs.
 *
 * Resend calls POST /api/auth/email/verify-request. That endpoint is
 * authenticated — it works here because signup already wrote a token
 * pair via setTokens() before redirecting us. The email argument is
 * kept on the hook for compatibility; the backend reads identity from
 * the JWT.
 */

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  Loader2,
  Mail,
  MailCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  useResendVerification,
  useVerifyEmail,
} from '@/features/auth/hooks/use-auth';
import { setTokens } from '@/features/auth/api/token-store';

interface Props {
  token: string | null;
  email: string | null;
}

interface IconBadgeProps {
  Icon: typeof Mail;
  tone?: 'primary' | 'success' | 'destructive';
  spin?: boolean;
}

function IconBadge({ Icon, tone = 'primary', spin = false }: IconBadgeProps) {
  const toneClass =
    tone === 'success'
      ? 'bg-success/10 text-success'
      : tone === 'destructive'
        ? 'bg-destructive/10 text-destructive'
        : 'bg-primary/10 text-primary';
  return (
    <span
      aria-hidden
      className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${toneClass}`}
    >
      <Icon className={`h-5 w-5 ${spin ? 'animate-spin' : ''}`} />
    </span>
  );
}

export function VerifyEmailLanding({ token, email }: Props) {
  const router = useRouter();
  const verify = useVerifyEmail();
  const resend = useResendVerification();
  const [status, setStatus] = React.useState<
    'idle' | 'verifying' | 'verified' | 'failed'
  >('idle');
  const [resendStatus, setResendStatus] = React.useState<
    'idle' | 'sent' | 'failed'
  >('idle');
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  // Auto-verify when a token is present (avoid double-fire in dev StrictMode)
  const fired = React.useRef(false);
  React.useEffect(() => {
    if (!token || fired.current) return;
    fired.current = true;
    setStatus('verifying');
    verify
      .mutateAsync(token)
      .then((res) => {
        if (res?.tokens) {
          setTokens(res.tokens);
        }
        setStatus('verified');
        setTimeout(() => router.push('/onboarding/plan'), 1500);
      })
      .catch((e: Error) => {
        setStatus('failed');
        setErrorMsg(e.message);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  async function handleResend() {
    setResendStatus('idle');
    try {
      await resend.mutateAsync(email ?? '');
      setResendStatus('sent');
    } catch {
      setResendStatus('failed');
    }
  }

  if (token) {
    if (status === 'verifying' || status === 'idle') {
      return (
        <div
          role="status"
          aria-live="polite"
          className="flex items-start gap-3 rounded-lg border border-border bg-card p-5 shadow-sm"
        >
          <IconBadge Icon={Loader2} spin />
          <div className="flex flex-col gap-1">
            <p className="text-sm font-semibold text-foreground">
              Verifying your email…
            </p>
            <p className="text-sm text-muted-foreground">
              This usually takes a second.
            </p>
          </div>
        </div>
      );
    }
    if (status === 'verified') {
      return (
        <div className="flex flex-col gap-4 rounded-lg border border-success/30 bg-success/5 p-5">
          <div className="flex items-start gap-3">
            <IconBadge Icon={MailCheck} tone="success" />
            <div className="flex flex-col gap-1">
              <p className="text-sm font-semibold text-foreground">
                Verified — redirecting…
              </p>
              <p className="text-sm text-muted-foreground">
                Hang tight, we’re sending you to onboarding.
              </p>
            </div>
          </div>
          <Button asChild variant="outline">
            <Link href="/onboarding/plan">Continue now</Link>
          </Button>
        </div>
      );
    }
    return (
      <div className="flex flex-col gap-4 rounded-lg border border-destructive/30 bg-destructive/5 p-5">
        <div className="flex items-start gap-3">
          <IconBadge Icon={AlertCircle} tone="destructive" />
          <div className="flex flex-col gap-1">
            <p className="text-sm font-semibold text-destructive">
              Could not verify email
            </p>
            <p className="text-sm text-muted-foreground">
              {errorMsg ?? 'The link may have expired or already been used.'}
            </p>
          </div>
        </div>
        <Button asChild variant="outline">
          <Link href="/sign-in">Back to sign in</Link>
        </Button>
      </div>
    );
  }

  // No token — pending / instructional state
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-4 rounded-lg border border-border bg-card p-5 shadow-sm">
        <div className="flex items-start gap-3">
          <IconBadge Icon={Mail} />
          <div className="flex flex-col gap-1">
            <p className="text-sm font-semibold text-foreground">
              Check your inbox
            </p>
            <p className="text-sm text-muted-foreground">
              We sent a verification link to{' '}
              <span className="font-mono font-medium text-foreground">
                {email ?? 'your email'}
              </span>
              . Click it to activate your account.
            </p>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          Didn’t see it? Check spam. The link expires in 24 hours.
        </p>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button onClick={handleResend} disabled={resend.isPending}>
          {resend.isPending ? 'Sending…' : 'Resend verification email'}
        </Button>
        <Button asChild variant="ghost">
          <Link href="/sign-up">Change email</Link>
        </Button>
      </div>

      {resendStatus === 'sent' ? (
        <p className="text-xs text-success" role="status">
          A new email is on the way.
        </p>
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
