'use client';

/**
 * Workspace settings (TASK-023).
 */

import * as React from 'react';
import { AuthPageProviders } from '@/features/auth/components/AuthPageProviders';
import { SettingsShell } from '@/features/auth/components/SettingsShell';
import { WorkspaceSettingsForm } from '@/features/workspace/components/WorkspaceSettingsForm';
import { useSession } from '@/features/auth/hooks/use-session';
import { useWorkspaceSettings } from '@/features/workspace/hooks/use-workspace';

function Inner() {
  const session = useSession();
  const wsQuery = useWorkspaceSettings(session.workspaceId);

  return (
    <SettingsShell
      title="Workspace"
      description="Identity, localization, and AI-extraction defaults for this workspace."
      breadcrumb={[
        { href: '/app', label: 'App' },
        { href: '/settings', label: 'Settings' },
        { label: 'Workspace' },
      ]}
    >
      {!session.workspaceId ? (
        <p className="text-sm text-destructive">No active workspace.</p>
      ) : wsQuery.isLoading ? (
        <p className="text-sm text-muted-foreground">Loading workspace…</p>
      ) : wsQuery.isError ? (
        <p className="text-sm text-destructive">
          {wsQuery.error?.message ?? 'Could not load workspace.'}
        </p>
      ) : wsQuery.data ? (
        <WorkspaceSettingsForm
          workspace={wsQuery.data}
          workspaceId={session.workspaceId}
          canEdit
        />
      ) : null}
    </SettingsShell>
  );
}

export default function WorkspaceSettingsPage() {
  return (
    <AuthPageProviders>
      <Inner />
    </AuthPageProviders>
  );
}
