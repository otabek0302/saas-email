import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthShell } from '@/features/auth/components/AuthShell';
import { AuthPageProviders } from '@/features/auth/components/AuthPageProviders';
import { SigninForm } from '@/features/auth/components/SigninForm';

export const metadata: Metadata = {
  title: 'Sign in',
  description: 'Sign in to your PromptLab workspace.',
};

interface PageProps {
  searchParams: Promise<{ next?: string; email?: string; message?: string }>;
}

export default async function SigninPage({ searchParams }: PageProps) {
  const { next, email, message } = await searchParams;
  const showAlreadyRegistered = message === 'already_registered';
  return (
    <AuthPageProviders>
      <AuthShell
        title="Sign in to PromptLab"
        subtitle="Welcome back."
        footer={
          <p>
            New to PromptLab?{' '}
            <Link
              href="/sign-up"
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              Create a workspace
            </Link>
          </p>
        }
      >
        {showAlreadyRegistered ? (
          <div
            role="status"
            className="rounded-md border border-primary/30 bg-primary/5 px-3 py-2 text-sm text-foreground"
          >
            <p className="font-medium">An account with this email already exists.</p>
            <p className="text-muted-foreground">
              Sign in with your password or use Google below.
            </p>
          </div>
        ) : null}
        <SigninForm
          next={next}
          defaultEmail={email}
          highlightGoogle={showAlreadyRegistered}
        />
      </AuthShell>
    </AuthPageProviders>
  );
}
