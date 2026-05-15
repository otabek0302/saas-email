import type { Metadata } from 'next';
import Link from 'next/link';
import { KeyRound } from 'lucide-react';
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
        subtitle="Enter the email on your account and we’ll send you a reset link."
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
        <div className="flex items-center gap-2 rounded-md border border-dashed border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
          <KeyRound className="h-4 w-4 text-primary" aria-hidden />
          <span>We’ll never reveal whether an account exists for that email.</span>
        </div>
        <ForgotForm />
      </AuthShell>
    </AuthPageProviders>
  );
}
