import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthShell } from '@/features/auth/components/AuthShell';
import { AuthPageProviders } from '@/features/auth/components/AuthPageProviders';
import { ForgotForm } from '@/features/auth/components/ForgotForm';

export const metadata: Metadata = {
  title: 'Reset your password',
  description: 'Get a password-reset link sent to your inbox.',
};

export default function ForgotPasswordPage() {
  return (
    <AuthPageProviders>
      <AuthShell
        title="Forgot your password?"
        subtitle="Enter your email and we'll send you a reset link."
        footer={
          <p>
            Remembered it?{' '}
            <Link
              href="/sign-in"
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              Back to sign in
            </Link>
          </p>
        }
      >
        <ForgotForm />
      </AuthShell>
    </AuthPageProviders>
  );
}
