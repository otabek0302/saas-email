import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { AuthShell } from '@/features/auth/components/AuthShell';
import { AuthPageProviders } from '@/features/auth/components/AuthPageProviders';
import { SignupForm } from '@/features/auth/components/SignupForm';

export const metadata: Metadata = {
  title: 'Create your workspace',
  description:
    'Start a free PromptLab trial — connect your inbox in minutes and let AI turn supplier emails into clean rows.',
};

export default async function SignupPage() {
  const t = await getTranslations('auth');
  const tCommon = await getTranslations('common');
  return (
    <AuthPageProviders>
      <AuthShell
        title={t('signup_title')}
        subtitle={t('signup_subtitle')}
        footer={
          <p>
            {t('have_account')}{' '}
            <Link
              href="/sign-in"
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              {tCommon('sign_in')}
            </Link>
          </p>
        }
      >
        <SignupForm />
      </AuthShell>
    </AuthPageProviders>
  );
}
