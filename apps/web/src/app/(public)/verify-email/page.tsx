import type { Metadata } from 'next';
import { AuthShell } from '@/features/auth/components/AuthShell';
import { AuthPageProviders } from '@/features/auth/components/AuthPageProviders';
import { VerifyEmailLanding } from '@/features/auth/components/VerifyEmailLanding';

export const metadata: Metadata = {
  title: 'Verify your email',
  robots: { index: false, follow: false },
};

interface PageProps {
  searchParams: Promise<{ token?: string; email?: string }>;
}

export default async function VerifyEmailPage({ searchParams }: PageProps) {
  const { token, email } = await searchParams;
  return (
    <AuthPageProviders>
      <AuthShell
        title={token ? 'Verifying your email…' : 'Confirm your email'}
        subtitle={
          token
            ? 'Hold tight — this only takes a second.'
            : 'You need to verify your email before signing in.'
        }
      >
        <VerifyEmailLanding token={token ?? null} email={email ?? null} />
      </AuthShell>
    </AuthPageProviders>
  );
}
