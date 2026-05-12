import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthShell } from '@/features/auth/components/AuthShell';
import { AuthPageProviders } from '@/features/auth/components/AuthPageProviders';
import { ResetForm } from '@/features/auth/components/ResetForm';

export const metadata: Metadata = {
  title: 'Set a new password',
  robots: { index: false, follow: false },
};

interface PageProps {
  searchParams: Promise<{ token?: string }>;
}

export default async function ResetPasswordPage({ searchParams }: PageProps) {
  const { token } = await searchParams;
  return (
    <AuthPageProviders>
      <AuthShell
        title="Set a new password"
        subtitle="Choose a strong password you haven't used before."
        footer={
          <p>
            <Link
              href="/sign-in"
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              Back to sign in
            </Link>
          </p>
        }
      >
        <ResetForm token={token ?? null} />
      </AuthShell>
    </AuthPageProviders>
  );
}
