'use client';

/**
 * /settings/workspace — single-workspace edit form.
 *
 * Lets the owner edit:
 *   - Workspace name (required, 2-120 chars)
 *   - Auto-confirm threshold (0-100%, mapped to 0..1 on the wire)
 *
 * Plus a destructive "Delete workspace" action gated behind a
 * type-the-name confirmation dialog.
 *
 * Empty state: the API auto-creates "My Workspace" on signup, but if
 * the user deleted their workspace they end up here without one. We
 * surface a "Create new workspace" prompt so they're never stuck.
 *
 * No mock fallbacks — all data flows through the real
 * `/api/workspaces/:id` surface.
 */

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { AuthPageProviders } from '@/features/auth/components/AuthPageProviders';
import { useSession } from '@/features/auth/hooks/use-session';
import { SettingsPageShell } from '../_components/settings-page-shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { WorkspaceSettingsForm } from '@/features/workspace/components/WorkspaceSettingsForm';
import {
  useCreateWorkspace,
  useDeleteWorkspace,
  useWorkspaceSettings,
} from '@/features/workspace/hooks/use-workspace';

const BREADCRUMB = [
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/settings', label: 'Settings' },
  { label: 'Workspace' },
];

function LoadingState() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-10 w-full" />
      </div>
      <div className="flex flex-col gap-3">
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-2 w-full" />
        <Skeleton className="h-3 w-2/3" />
      </div>
      <div className="flex justify-end">
        <Skeleton className="h-10 w-32" />
      </div>
    </div>
  );
}

function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col gap-3 rounded-md border border-destructive/30 bg-destructive/5 p-4">
      <p className="text-sm font-medium text-destructive">
        Could not load workspace
      </p>
      <p className="text-sm text-muted-foreground">{message}</p>
      <div>
        <Button variant="outline" size="sm" onClick={onRetry}>
          Retry
        </Button>
      </div>
    </div>
  );
}

function EmptyState() {
  const router = useRouter();
  const create = useCreateWorkspace();
  const [name, setName] = React.useState('My Workspace');
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  async function handleCreate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitError(null);
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setSubmitError('Workspace name must be at least 2 characters');
      return;
    }
    try {
      const result = await create.mutateAsync(trimmed);
      if (!result) {
        const msg = 'Could not create workspace. Please try again.';
        setSubmitError(msg);
        toast.error(msg);
        return;
      }
      toast.success('Workspace created');
      // Force a reload so the session cookie / workspace id picks up.
      router.refresh();
      // Soft navigate to /dashboard which will pick the new workspace up.
      router.push('/dashboard');
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Could not create workspace';
      setSubmitError(msg);
      toast.error(msg);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-base font-semibold text-foreground">
          You don&apos;t have a workspace yet
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          A workspace holds your mailbox connections, extracted records,
          and audit log. Create one to get started.
        </p>
      </div>
      <form onSubmit={handleCreate} className="flex flex-col gap-3" noValidate>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="new-ws-name">Workspace name</Label>
          <Input
            id="new-ws-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="My Workspace"
            maxLength={120}
            required
          />
        </div>
        {submitError ? (
          <p role="alert" className="text-sm text-destructive">
            {submitError}
          </p>
        ) : null}
        <div className="flex justify-end">
          <Button type="submit" disabled={create.isPending}>
            {create.isPending ? 'Creating…' : 'Create workspace'}
          </Button>
        </div>
      </form>
    </div>
  );
}

interface DangerZoneProps {
  readonly workspaceId: string;
  readonly workspaceName: string;
}

function DangerZone({ workspaceId, workspaceName }: DangerZoneProps) {
  const router = useRouter();
  const del = useDeleteWorkspace(workspaceId);
  const [open, setOpen] = React.useState(false);
  const [confirmInput, setConfirmInput] = React.useState('');
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  const canConfirm = confirmInput.trim() === workspaceName.trim();

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (!next) {
      setConfirmInput('');
      setSubmitError(null);
    }
  }

  async function handleDelete() {
    if (!canConfirm) return;
    setSubmitError(null);
    try {
      await del.mutateAsync();
      toast.success('Workspace deleted');
      setOpen(false);
      // Wipe the workspace cookie so the dashboard picks the next one.
      if (typeof document !== 'undefined') {
        document.cookie = 'promptlab_workspace_id=; Max-Age=0; path=/';
      }
      router.push('/dashboard');
      router.refresh();
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Could not delete workspace';
      setSubmitError(msg);
      toast.error(msg);
    }
  }

  return (
    <section className="flex flex-col gap-4 rounded-md border border-destructive/30 bg-destructive/5 p-4">
      <div>
        <h2 className="text-base font-semibold text-destructive">Danger zone</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Deleting this workspace permanently removes all mailbox
          connections, extracted records, members, and audit log entries.
          This action cannot be undone.
        </p>
      </div>
      <div>
        <Button variant="destructive" onClick={() => setOpen(true)}>
          Delete workspace
        </Button>
      </div>

      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete workspace?</DialogTitle>
            <DialogDescription>
              This will permanently delete{' '}
              <span className="font-mono text-foreground">{workspaceName}</span>{' '}
              and everything in it. To confirm, type the workspace name
              below.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-2">
            <Label htmlFor="confirm-ws-name">
              Type{' '}
              <span className="font-mono text-foreground">{workspaceName}</span>{' '}
              to confirm
            </Label>
            <Input
              id="confirm-ws-name"
              value={confirmInput}
              onChange={(e) => setConfirmInput(e.target.value)}
              autoComplete="off"
              autoFocus
              placeholder={workspaceName}
            />
          </div>

          {submitError ? (
            <p role="alert" className="text-sm text-destructive">
              {submitError}
            </p>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
              disabled={del.isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleDelete}
              disabled={!canConfirm || del.isPending}
            >
              {del.isPending ? 'Deleting…' : 'Delete workspace'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function WorkspaceSettingsInner() {
  const session = useSession();
  const workspaceId = session.workspaceId;
  const query = useWorkspaceSettings(workspaceId);

  let body: React.ReactNode;
  if (session.isLoading) {
    body = <LoadingState />;
  } else if (!workspaceId) {
    body = <EmptyState />;
  } else if (query.isLoading) {
    body = <LoadingState />;
  } else if (query.isError || !query.data) {
    body = (
      <ErrorState
        message={query.error?.message ?? 'Unknown error'}
        onRetry={() => void query.refetch()}
      />
    );
  } else {
    const workspace = query.data;
    body = (
      <div className="flex flex-col gap-8">
        <WorkspaceSettingsForm
          workspace={workspace}
          workspaceId={workspaceId}
          canEdit
        />
        <Separator />
        <DangerZone
          workspaceId={workspaceId}
          workspaceName={workspace.name}
        />
      </div>
    );
  }

  return (
    <SettingsPageShell
      title="Workspace"
      description="Edit your workspace name and AI-extraction defaults."
      breadcrumb={BREADCRUMB}
    >
      {body}
    </SettingsPageShell>
  );
}

export default function WorkspaceSettingsPage() {
  return (
    <AuthPageProviders>
      <WorkspaceSettingsInner />
    </AuthPageProviders>
  );
}
