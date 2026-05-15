import type { Metadata } from 'next';
import Link from 'next/link';
import { Mail, KeyRound } from 'lucide-react';
import { AuthShell } from '@/features/auth/components/AuthShell';
import { AuthPageProviders } from '@/features/auth/components/AuthPageProviders';
import { ResendVerificationInline } from '@/features/auth/components/ResendVerificationInline';

export const metadata: Metadata = {
  title: 'Check your inbox',
  robots: { index: false, follow: false },
};

interface PageProps {
  searchParams: Promise<{ email?: string; reason?: string }>;
}

type Reason = 'reset' | 'verify';

function isReason(value: string | undefined): value is Reason {
  return value === 'reset' || value === 'verify';
}

interface ReasonCopy {
  pageTitle: string;
  pageSubtitle: string;
  cardTitle: string;
  cardBody: string;
  expires: string;
  Icon: typeof Mail;
}

const COPY: Record<Reason, ReasonCopy> = {
  reset: {
    pageTitle: 'Password reset link sent',
    pageSubtitle: 'Open the email to choose a new password.',
    cardTitle: 'Check your inbox',
    cardBody:
      'If an account exists for that address, we just emailed reset instructions to it.',
    expires: 'The link expires in 30 minutes. Check spam if you don’t see it.',
    Icon: KeyRound,
  },
  verify: {
    pageTitle: 'Check your email',
    pageSubtitle: 'One last step — confirm your address to activate the workspace.',
    cardTitle: 'Verification link sent',
    cardBody:
      'We sent a one-time verification link. Click it to activate your account and continue setup.',
    expires: 'The link expires in 24 hours. Check spam if you don’t see it.',
    Icon: Mail,
  },
};

export default async function SentSuccessPage({ searchParams }: PageProps) {
  const { email, reason } = await searchParams;
  const safeReason: Reason = isReason(reason) ? reason : 'reset';
  const copy = COPY[safeReason];
  const { Icon } = copy;

  return (
    <AuthPageProviders>
      <AuthShell
        title={copy.pageTitle}
        subtitle={copy.pageSubtitle}
        footer={
          <p>
            <Link
              href="/sign-in"
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              ← Back to sign in
            </Link>
          </p>
        }
      >
        <div
          role="status"
          className="flex flex-col gap-4 rounded-lg border border-border bg-card p-5 shadow-sm"
        >
          <div className="flex items-start gap-3">
            <span
              aria-hidden
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"
            >
              <Icon className="h-5 w-5" />
            </span>
            <div className="flex flex-col gap-1">
              <p className="text-sm font-semibold text-foreground">
                {copy.cardTitle}
              </p>
              <p className="text-sm text-muted-foreground">{copy.cardBody}</p>
            </div>
          </div>

          {email ? (
            <p className="rounded-md border border-dashed border-border bg-muted/40 px-3 py-2 text-sm">
              <span className="text-muted-foreground">Sent to </span>
              <span className="font-mono font-medium text-foreground">{email}</span>
            </p>
          ) : null}

          <p className="text-xs text-muted-foreground">{copy.expires}</p>

          {safeReason === 'verify' ? (
            <ResendVerificationInline email={email ?? null} />
          ) : null}
        </div>
      </AuthShell>
    </AuthPageProviders>
  );
}
