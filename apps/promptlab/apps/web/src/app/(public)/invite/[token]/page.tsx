import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AuthShell } from '@/features/auth/components/AuthShell';
import { AuthPageProviders } from '@/features/auth/components/AuthPageProviders';
import { InviteAcceptCard } from '@/features/auth/components/InviteAcceptCard';

export const metadata: Metadata = {
  title: 'Accept invite',
  description: 'Accept an invitation to join a PromptLab workspace.',
  robots: { index: false, follow: false },
};

interface PageProps {
  params: Promise<{ token: string }>;
}

export default async function InvitePage({ params }: PageProps) {
  const { token } = await params;
  if (!token || token.length < 8) notFound();
  return (
    <AuthPageProviders>
      <AuthShell
        title="You've been invited"
        subtitle="Review the workspace details and accept to join."
      >
        <InviteAcceptCard token={token} />
      </AuthShell>
    </AuthPageProviders>
  );
}
