import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthShell } from '@/features/auth/components/AuthShell';
import { AuthPageProviders } from '@/features/auth/components/AuthPageProviders';
import { SignupForm } from '@/features/auth/components/SignupForm';

export const metadata: Metadata = {
  title: 'Create your workspace',
  description:
    'Start a free PromptLab trial — connect your inbox in minutes and let AI turn supplier emails into clean rows.',
};

export default async function SignupPage() {
  return (
    <AuthPageProviders>
      <AuthShell
        title="Create your workspace"
        subtitle="Start a 3-day trial. No credit card. Cancel anytime."
        footer={
          <p>
            Already have an account?{' '}
            <Link
              href="/sign-in"
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              Sign in
            </Link>
          </p>
        }
      >
        <SignupForm />
      </AuthShell>
    </AuthPageProviders>
  );
}
