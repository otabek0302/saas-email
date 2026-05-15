'use client';

/**
 * Members management (TASK-023 / TASK-024).
 *
 * Lists active members, pending invites, and seat usage. Owner/Admin can
 * invite, change role, remove, and revoke pending invites.
 */

import * as React from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { AuthPageProviders } from '@/features/auth/components/AuthPageProviders';
import { SettingsShell } from '@/features/auth/components/SettingsShell';
import { MembersTable } from '@/features/workspace/components/MembersTable';
import { SeatCountWidget } from '@/features/workspace/components/SeatCountWidget';
import { useSession } from '@/features/auth/hooks/use-session';
import {
  useInvites,
  useMembers,
  useResendInvite,
  useRevokeInvite,
  useWorkspaceSettings,
} from '@/features/workspace/hooks/use-workspace';
import { ROLE_LABELS } from '@/features/workspace/components/RoleSelect';

function PendingInvites({ workspaceId }: { workspaceId: string }) {
  const invitesQuery = useInvites(workspaceId);
  const revoke = useRevokeInvite(workspaceId);
  const resend = useResendInvite(workspaceId);
  const [resentId, setResentId] = React.useState<string | null>(null);

  if (invitesQuery.isLoading) return <p className="text-sm text-muted-foreground">Loading invites…</p>;
  if (invitesQuery.isError)
    return (
      <p className="text-sm text-destructive">
        {invitesQuery.error?.message ?? 'Could not load invites.'}
      </p>
    );
  if (!invitesQuery.data?.length)
    return (
      <p className="text-sm text-muted-foreground">No pending invites.</p>
    );

  return (
    <ul className="divide-y divide-border overflow-hidden rounded-md border border-border">
      {invitesQuery.data.map((inv) => (
        <li
          key={inv.id}
          className="flex flex-wrap items-center gap-3 bg-card px-4 py-3 sm:flex-nowrap"
        >
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-foreground">{inv.email}</p>
            <p className="font-mono text-xs text-muted-foreground">
              {ROLE_LABELS[inv.role]} · expires {new Date(inv.expiresAt).toLocaleDateString()}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="ghost"
              onClick={async () => {
                await resend.mutateAsync(inv.id);
                setResentId(inv.id);
                setTimeout(() => setResentId(null), 2500);
              }}
              disabled={resend.isPending}
            >
              {resentId === inv.id ? 'Sent!' : 'Resend'}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="text-destructive hover:bg-destructive/10"
              onClick={() => revoke.mutate(inv.id)}
              disabled={revoke.isPending}
            >
              Revoke
            </Button>
          </div>
        </li>
      ))}
    </ul>
  );
}

function Inner() {
  const session = useSession();
  const wsQuery = useWorkspaceSettings(session.workspaceId);
  const membersQuery = useMembers(session.workspaceId);

  const actorRole = React.useMemo(() => {
    if (!session.user || !membersQuery.data) return null;
    const me = membersQuery.data.find((m) => m.email === session.user!.email);
    return me?.role ?? null;
  }, [session.user, membersQuery.data]);

  const canManage = actorRole === 'workspace_owner' || actorRole === 'workspace_admin';

  return (
    <SettingsShell
      title="Members"
      description="Invite teammates, manage roles, and track seat usage."
      breadcrumb={[
        { href: '/app', label: 'App' },
        { href: '/settings', label: 'Settings' },
        { label: 'Members' },
      ]}
      actions={
        canManage ? (
          <Button asChild>
            <Link href="/settings/members/invite">Invite member</Link>
          </Button>
        ) : null
      }
    >
      <div className="flex flex-col gap-6">
        {wsQuery.data ? (
          <SeatCountWidget
            used={wsQuery.data.seatUsed ?? 0}
            limit={wsQuery.data.seatLimit ?? 0}
            plan={wsQuery.data.plan}
          />
        ) : null}

        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
            Active members
          </h2>
          {!session.workspaceId ? (
            <p className="text-sm text-destructive">No active workspace.</p>
          ) : membersQuery.isLoading ? (
            <p className="text-sm text-muted-foreground">Loading members…</p>
          ) : membersQuery.isError ? (
            <p className="text-sm text-destructive">
              {membersQuery.error?.message ?? 'Could not load members.'}
            </p>
          ) : (
            <MembersTable
              workspaceId={session.workspaceId}
              members={membersQuery.data ?? []}
              actorEmail={session.user?.email ?? null}
              actorRole={actorRole}
            />
          )}
        </section>

        {canManage ? (
          <section className="flex flex-col gap-3">
            <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
              Pending invites
            </h2>
            {session.workspaceId ? (
              <PendingInvites workspaceId={session.workspaceId} />
            ) : null}
          </section>
        ) : null}
      </div>
    </SettingsShell>
  );
}

export default function MembersPage() {
  return (
    <AuthPageProviders>
      <Inner />
    </AuthPageProviders>
  );
}
