'use client';

/**
 * Invite-member form page (TASK-024).
 */

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { AuthPageProviders } from '@/features/auth/components/AuthPageProviders';
import { SettingsShell } from '@/features/auth/components/SettingsShell';
import { InviteForm } from '@/features/workspace/components/InviteForm';
import { SeatCountWidget } from '@/features/workspace/components/SeatCountWidget';
import { useSession } from '@/features/auth/hooks/use-session';
import { useWorkspaceSettings } from '@/features/workspace/hooks/use-workspace';

function Inner() {
  const router = useRouter();
  const session = useSession();
  const wsQuery = useWorkspaceSettings(session.workspaceId);

  return (
    <SettingsShell
      title="Invite a teammate"
      description="They'll get an email with a link to accept and create their account."
      breadcrumb={[
        { href: '/app', label: 'App' },
        { href: '/settings', label: 'Settings' },
        { href: '/settings/members', label: 'Members' },
        { label: 'Invite' },
      ]}
    >
      {!session.workspaceId ? (
        <p className="text-sm text-destructive">No active workspace.</p>
      ) : wsQuery.isLoading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : wsQuery.isError || !wsQuery.data ? (
        <p className="text-sm text-destructive">
          {wsQuery.error?.message ?? 'Could not load workspace.'}
        </p>
      ) : (
        <div className="flex flex-col gap-6">
          <SeatCountWidget
            used={wsQuery.data.seatUsed ?? 0}
            limit={wsQuery.data.seatLimit ?? 0}
            plan={wsQuery.data.plan}
          />
          <InviteForm
            workspaceId={session.workspaceId}
            seatUsed={wsQuery.data.seatUsed ?? 0}
            seatLimit={wsQuery.data.seatLimit ?? 0}
            consumesSeat={wsQuery.data.plan === 'enterprise'}
            onSent={() => {
              // Navigate back to members list after a brief delay so the
              // success toast (rendered by InviteForm) is visible first.
              setTimeout(() => router.push('/settings/members'), 1200);
            }}
          />
        </div>
      )}
    </SettingsShell>
  );
}

export default function InviteMemberPage() {
  return (
    <AuthPageProviders>
      <Inner />
    </AuthPageProviders>
  );
}
