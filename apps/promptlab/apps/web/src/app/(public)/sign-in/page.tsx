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
  searchParams: Promise<{ next?: string }>;
}

export default async function SigninPage({ searchParams }: PageProps) {
  const { next } = await searchParams;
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
        <SigninForm next={next} />
      </AuthShell>
    </AuthPageProviders>
  );
}
