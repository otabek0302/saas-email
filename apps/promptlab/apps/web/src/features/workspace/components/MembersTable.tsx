'use client';

/**
 * Workspace members table (TASK-023).
 *
 * Live updates via TanStack Query — role changes / removals refetch the
 * list automatically. Per HARD CONTRACT, role-change UI lives in
 * `RoleSelect`, removal UI in `RemoveMemberDialog`.
 *
 * Mobile: cards. Desktop: table.
 */

import * as React from 'react';
import type { WorkspaceRole } from '@promptlab/types';
import { Button } from '@/components/ui/button';
import { cn } from '@/shared/lib/utils';
import {
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  RoleSelect,
} from './RoleSelect';
import { RemoveMemberDialog } from './RemoveMemberDialog';
import type { Member } from '@/features/workspace/api/client';
import {
  useChangeMemberRole,
  useRemoveMember,
} from '@/features/workspace/hooks/use-workspace';

interface Props {
  workspaceId: string;
  members: Member[];
  /** Email of the actor — used to forbid self-demote/self-remove. */
  actorEmail: string | null;
  actorRole: WorkspaceRole | null;
}

function initials(name: string): string {
  return name
    .split(/\s+/u)
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

function formatRelative(iso: string | null): string {
  if (!iso) return 'Never';
  const d = new Date(iso);
  const diffMs = Date.now() - d.getTime();
  const days = Math.floor(diffMs / (24 * 3600_000));
  if (days < 1) return 'today';
  if (days < 2) return 'yesterday';
  if (days < 30) return `${days} days ago`;
  return d.toLocaleDateString();
}

function canActOn(actorRole: WorkspaceRole | null, target: Member, actorEmail: string | null): {
  canChangeRole: boolean;
  canRemove: boolean;
} {
  if (target.email === actorEmail) return { canChangeRole: false, canRemove: false };
  if (target.role === 'workspace_owner') return { canChangeRole: false, canRemove: false };
  if (actorRole === 'workspace_owner' || actorRole === 'workspace_admin') {
    return { canChangeRole: true, canRemove: true };
  }
  return { canChangeRole: false, canRemove: false };
}

export function MembersTable({ workspaceId, members, actorEmail, actorRole }: Props) {
  const changeRole = useChangeMemberRole(workspaceId);
  const removeMember = useRemoveMember(workspaceId);
  const [pendingRemoval, setPendingRemoval] = React.useState<Member | null>(null);

  async function handleRoleChange(memberId: string, role: WorkspaceRole) {
    try {
      await changeRole.mutateAsync({ memberId, role });
    } catch {
      /* TanStack Query surfaces the error globally; no local toast yet (design owns Toast) */
    }
  }

  return (
    <>
      <div className="hidden overflow-hidden rounded-md border border-border md:block">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left text-xs font-medium uppercase tracking-widest text-muted-foreground">
            <tr>
              <th scope="col" className="px-4 py-3">Member</th>
              <th scope="col" className="px-4 py-3">Role</th>
              <th scope="col" className="px-4 py-3">Joined</th>
              <th scope="col" className="px-4 py-3">Last active</th>
              <th scope="col" className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border bg-card">
            {members.map((m) => {
              const acts = canActOn(actorRole, m, actorEmail);
              const isSelf = m.email === actorEmail;
              return (
                <tr key={m.id} className="hover:bg-muted/30">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <span
                        aria-hidden
                        className={cn(
                          'inline-flex h-9 w-9 items-center justify-center rounded-full',
                          'bg-primary/10 font-mono text-sm font-semibold text-primary',
                        )}
                      >
                        {initials(m.name || m.email)}
                      </span>
                      <div className="flex flex-col">
                        <span className="font-medium text-foreground">
                          {m.name}
                          {isSelf ? (
                            <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
                              you
                            </span>
                          ) : null}
                        </span>
                        <span className="font-mono text-xs text-muted-foreground">{m.email}</span>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {acts.canChangeRole ? (
                      <RoleSelect
                        value={m.role}
                        onChange={(r) => handleRoleChange(m.id, r)}
                        disabled={changeRole.isPending}
                        ariaLabel={`Change role for ${m.name}`}
                      />
                    ) : (
                      <div className="flex flex-col">
                        <span className="text-foreground">{ROLE_LABELS[m.role]}</span>
                        <span className="text-xs text-muted-foreground">{ROLE_DESCRIPTIONS[m.role]}</span>
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {new Date(m.joinedAt).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{formatRelative(m.lastActiveAt)}</td>
                  <td className="px-4 py-3 text-right">
                    {acts.canRemove ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                        onClick={() => setPendingRemoval(m)}
                      >
                        Remove
                      </Button>
                    ) : null}
                  </td>
                </tr>
              );
            })}
            {members.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                  No members yet. Invite your team to get started.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {/* Mobile cards */}
      <div className="flex flex-col gap-2 md:hidden">
        {members.map((m) => {
          const acts = canActOn(actorRole, m, actorEmail);
          return (
            <div key={m.id} className="rounded-md border border-border bg-card p-3">
              <div className="flex items-center gap-3">
                <span
                  aria-hidden
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 font-mono text-sm font-semibold text-primary"
                >
                  {initials(m.name || m.email)}
                </span>
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-medium text-foreground">{m.name}</span>
                  <span className="truncate font-mono text-xs text-muted-foreground">{m.email}</span>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between gap-3">
                {acts.canChangeRole ? (
                  <RoleSelect
                    value={m.role}
                    onChange={(r) => handleRoleChange(m.id, r)}
                    disabled={changeRole.isPending}
                    ariaLabel={`Change role for ${m.name}`}
                  />
                ) : (
                  <span className="text-xs font-medium text-foreground">{ROLE_LABELS[m.role]}</span>
                )}
                {acts.canRemove ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive hover:bg-destructive/10"
                    onClick={() => setPendingRemoval(m)}
                  >
                    Remove
                  </Button>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>

      {pendingRemoval ? (
        <RemoveMemberDialog
          open
          onOpenChange={(open) => {
            if (!open) setPendingRemoval(null);
          }}
          memberName={pendingRemoval.name}
          memberEmail={pendingRemoval.email}
          isPending={removeMember.isPending}
          onConfirm={async () => {
            await removeMember.mutateAsync(pendingRemoval.id);
            setPendingRemoval(null);
          }}
        />
      ) : null}
    </>
  );
}
