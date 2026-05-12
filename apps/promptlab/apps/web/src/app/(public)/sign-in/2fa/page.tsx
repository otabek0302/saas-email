import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthShell } from '@/features/auth/components/AuthShell';
import { AuthPageProviders } from '@/features/auth/components/AuthPageProviders';
import { TotpChallenge } from '@/features/auth/components/TotpChallenge';

export const metadata: Metadata = {
  title: 'Two-factor authentication',
  description: 'Confirm your identity with a 6-digit code or backup code.',
  robots: { index: false, follow: false },
};

interface PageProps {
  searchParams: Promise<{ ct?: string; next?: string }>;
}

export default async function TwoFactorChallengePage({ searchParams }: PageProps) {
  const { ct, next } = await searchParams;
  return (
    <AuthPageProviders>
      <AuthShell
        title="Verify it's you"
        subtitle="Two-factor authentication is enabled on your account."
        footer={
          <p>
            Back to{' '}
            <Link
              href="/sign-in"
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              sign in
            </Link>
          </p>
        }
      >
        <TotpChallenge challengeToken={ct ?? null} next={next} />
      </AuthShell>
    </AuthPageProviders>
  );
}
