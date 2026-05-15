'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Check, ChevronsUpDown, Loader2, Plus } from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useCreateWorkspace } from '@/features/workspace/hooks/use-workspace';

export interface Workspace {
  id: string;
  name: string;
}

export interface WorkspaceSwitcherProps {
  workspaces: readonly Workspace[];
  activeId?: string;
  onSelect?: (id: string) => void;
  /**
   * Optional override for the create handler. When omitted the switcher
   * runs its own POST /api/workspaces flow with a 404 → local-fallback.
   */
  onCreateWorkspace?: () => void;
  className?: string;
}

const WORKSPACE_COOKIE = 'promptlab_workspace_id';

function setWorkspaceCookie(id: string) {
  if (typeof document === 'undefined') return;
  // 30-day persistence, path-wide. Non-HttpOnly so the session hook can read it.
  const maxAge = 60 * 60 * 24 * 30;
  document.cookie = `${WORKSPACE_COOKIE}=${encodeURIComponent(id)}; path=/; max-age=${maxAge}; SameSite=Lax`;
}

interface CreateWorkspaceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (workspace: Workspace) => void;
}

function CreateWorkspaceDialog({ open, onOpenChange, onCreated }: CreateWorkspaceDialogProps) {
  const [name, setName] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // Reset state when the dialog closes.
  React.useEffect(() => {
    if (!open) {
      setName('');
      setSubmitting(false);
      setError(null);
    }
  }, [open]);

  const createMutation = useCreateWorkspace();

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setError('Workspace name must be at least 2 characters.');
      return;
    }
    setSubmitting(true);
    setError(null);

    try {
      const created = await createMutation.mutateAsync(trimmed);
      if (!created) {
        setError('Could not create workspace. Please try again.');
        return;
      }
      onCreated({ id: created.id, name: created.name });
      onOpenChange(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not create workspace.',
      );
      if (typeof console !== 'undefined' && console.warn) {
        console.warn(
          '[workspace-switcher] create failed:',
          err instanceof Error ? err.message : err,
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Create workspace</DialogTitle>
            <DialogDescription>
              Workspaces keep mailboxes, members, and audit logs separate. You can switch
              between them at any time.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-2">
            <Label htmlFor="workspace-name">Workspace name</Label>
            <Input
              id="workspace-name"
              name="name"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Acme Procurement"
              autoFocus
              required
              minLength={2}
              maxLength={80}
              disabled={submitting}
            />
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting || name.trim().length < 2}>
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Creating…
                </>
              ) : (
                'Create'
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Combobox-style workspace switcher for the sidebar header.
 *
 * Includes a "+ Create workspace" item that opens a modal dialog. On
 * successful create the new workspace is appended to local state, the
 * `promptlab_workspace_id` cookie is updated, and the router refreshes so
 * the session hook re-reads the cookie.
 */
export function WorkspaceSwitcher({
  workspaces,
  activeId,
  onSelect,
  onCreateWorkspace,
  className,
}: WorkspaceSwitcherProps) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [localExtras, setLocalExtras] = React.useState<readonly Workspace[]>([]);

  const merged = React.useMemo<readonly Workspace[]>(() => {
    if (localExtras.length === 0) return workspaces;
    const seen = new Set(workspaces.map((w) => w.id));
    const extras = localExtras.filter((w) => !seen.has(w.id));
    return [...workspaces, ...extras];
  }, [workspaces, localExtras]);

  const active = merged.find((w) => w.id === activeId) ?? merged[0];

  function handleCreated(workspace: Workspace) {
    setLocalExtras((prev) => [...prev, workspace]);
    // Activate it via cookie + router refresh so dependent hooks rebind.
    setWorkspaceCookie(workspace.id);
    onSelect?.(workspace.id);
    router.refresh();
  }

  function handleSelect(id: string) {
    if (id === active?.id) {
      setOpen(false);
      return;
    }
    setWorkspaceCookie(id);
    onSelect?.(id);
    setOpen(false);
    router.refresh();
  }

  function handleCreateClick() {
    setOpen(false);
    if (onCreateWorkspace) {
      onCreateWorkspace();
      return;
    }
    setDialogOpen(true);
  }

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            role="combobox"
            aria-expanded={open}
            aria-label="Switch workspace"
            className={cn('w-[220px] justify-between', className)}
          >
            {active?.name ?? 'Select workspace'}
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[220px] p-0" align="start">
          <Command>
            <CommandInput placeholder="Search workspaces..." />
            <CommandList>
              <CommandEmpty>No workspaces found.</CommandEmpty>
              <CommandGroup heading="Workspaces">
                {merged.map((w) => (
                  <CommandItem
                    key={w.id}
                    value={w.name}
                    onSelect={() => handleSelect(w.id)}
                  >
                    <Check
                      className={cn(
                        'mr-2 h-4 w-4',
                        active?.id === w.id ? 'opacity-100' : 'opacity-0',
                      )}
                    />
                    {w.name}
                  </CommandItem>
                ))}
              </CommandGroup>
              <CommandSeparator />
              <CommandGroup>
                <CommandItem onSelect={handleCreateClick} value="__create_workspace__">
                  <Plus className="mr-2 h-4 w-4" />
                  Create workspace
                </CommandItem>
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>

      <CreateWorkspaceDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onCreated={handleCreated}
      />
    </>
  );
}
