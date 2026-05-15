'use client';

/**
 * Onboarding: name your first workspace.
 *
 * Mounted under (dashboard) so the user is already authenticated when
 * they land here. The dashboard sidebar's WorkspaceSwitcher renders an
 * empty-state prompt while `workspaces.length === 0`, and the main
 * column hosts this form. After successful create:
 *   - Cookie `promptlab_workspace_id` is set to the new workspace id
 *   - `['workspace', 'mine']` query is invalidated
 *   - Router pushes to `/integrations` (the next step is connecting a mailbox)
 */
import { useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useCreateWorkspace } from '@/features/workspace/hooks/use-workspace';
import { useWorkspaceLimits } from '@/features/workspace/hooks/use-workspace-limits';

const WS_COOKIE = 'promptlab_workspace_id';

function setWorkspaceCookie(id: string): void {
  if (typeof document === 'undefined') return;
  const maxAge = 60 * 60 * 24 * 30;
  document.cookie = `${WS_COOKIE}=${encodeURIComponent(id)}; path=/; max-age=${maxAge}; samesite=lax`;
}

export default function OnboardingWorkspacePage() {
  // Wrap in Suspense — useSearchParams() needs it under Next 15 static-export
  // mode. The outer shell is otherwise identical.
  return (
    <Suspense fallback={null}>
      <OnboardingWorkspaceInner />
    </Suspense>
  );
}

function OnboardingWorkspaceInner() {
  const router = useRouter();
  const qc = useQueryClient();
  const params = useSearchParams();
  const isCreatingMore = params.get('action') === 'create';

  const [name, setName] = useState('');
  const create = useCreateWorkspace();
  const limits = useWorkspaceLimits();

  // Plan-quota gate: if the user is at their limit, redirect back to
  // /dashboard. They'll need to upgrade or delete a workspace first.
  useEffect(() => {
    if (limits.isLoading) return;
    if (!limits.canCreate && isCreatingMore) {
      toast.error(`Plan "${limits.plan}" allows ${limits.max} workspace(s). Upgrade or delete one to add more.`);
      router.replace('/dashboard');
    }
  }, [limits.isLoading, limits.canCreate, limits.plan, limits.max, isCreatingMore, router]);

  async function handleSubmit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length === 0) {
      toast.error('Give your workspace a name first.');
      return;
    }
    try {
      const ws = await create.mutateAsync(trimmed);
      if (!ws) {
        toast.error('Could not create workspace. Please try again.');
        return;
      }
      setWorkspaceCookie(ws.id);
      // Refresh the workspace list + plan-limits + everything else.
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['workspace', 'mine'] }),
        qc.invalidateQueries({ queryKey: ['workspaces', 'limits'] }),
      ]);
      toast.success(`"${ws.name}" created — let's connect a mailbox.`);
      router.push('/integrations');
    } catch (err) {
      toast.error((err as Error).message || 'Failed to create workspace');
    }
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col items-center justify-center px-6 py-10">
      <div className="w-full rounded-lg border bg-card p-6">
        <header className="mb-5 space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {isCreatingMore ? 'Create another workspace' : 'Name your first workspace'}
          </h1>
          <p className="text-sm text-muted-foreground">
            {isCreatingMore
              ? 'Each workspace has its own connected mailboxes and extracted records — handy for separating clients, projects, or personal vs work mail.'
              : "Workspaces are how PromptLab separates different mailboxes and their extracted records. You can rename it later — pick anything that helps you keep track."}
          </p>
        </header>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="workspace-name" className="text-sm">Workspace name</Label>
            <Input
              id="workspace-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Acme Inc., Personal, Client work"
              maxLength={120}
              autoFocus
              required
              disabled={create.isPending}
            />
            {limits.plan ? (
              <p className="text-xs text-muted-foreground">
                Plan <span className="font-medium capitalize text-foreground">{limits.plan}</span> · {limits.current}/{limits.max} workspaces used
              </p>
            ) : null}
          </div>

          <Button type="submit" disabled={create.isPending || !name.trim()} className="w-full">
            {create.isPending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Creating…
              </>
            ) : (
              'Create workspace and continue'
            )}
          </Button>
        </form>
      </div>
    </main>
  );
}
