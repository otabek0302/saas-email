'use client';

/**
 * Sidebar workspace switcher.
 *
 * Replaces the static logo at the top of the dashboard sidebar with a
 * dropdown listing every workspace the signed-in user owns. Picking a
 * workspace rewrites the `promptlab_workspace_id` cookie and invalidates
 * the whole TanStack Query cache so per-workspace data (accounts,
 * extracted records, dashboard summary) refetches against the new scope.
 *
 * Below the workspace list sits the plan-quota badge + a "Create new
 * workspace" affordance that's disabled when the user is at their plan's
 * limit (`canCreate === false`).
 */
import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { Check, ChevronsUpDown, Plus, Loader2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/shared/lib/utils';
import { useMyWorkspaces } from '@/features/workspace/hooks/use-workspace';
import { useWorkspaceLimits } from '@/features/workspace/hooks/use-workspace-limits';

const WS_COOKIE = 'promptlab_workspace_id';

function setWorkspaceCookie(id: string): void {
  if (typeof document === 'undefined') return;
  // 30-day cookie, root path, lax so cross-tab navigation keeps the
  // selection. Matches the cookie the API + middleware already read.
  const maxAge = 60 * 60 * 24 * 30;
  document.cookie = `${WS_COOKIE}=${encodeURIComponent(id)}; path=/; max-age=${maxAge}; samesite=lax`;
}

function readWorkspaceCookie(): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${WS_COOKIE}=([^;]+)`));
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

export function WorkspaceSwitcher() {
  const router = useRouter();
  const qc = useQueryClient();
  const workspaces = useMyWorkspaces();
  const limits = useWorkspaceLimits();

  // Don't read document.cookie during the initial render — the server
  // tree won't have access to it and React 19 throws hydration error #418
  // when the first client paint disagrees with the SSR markup. Defer the
  // cookie read to a post-mount effect so SSR and the first client paint
  // both see `activeId === null`, then the second client paint updates.
  const [activeId, setActiveId] = React.useState<string | null>(null);
  React.useEffect(() => {
    setActiveId(readWorkspaceCookie());
  }, []);

  const active = workspaces.data?.find((w) => w.id === activeId) ?? workspaces.data?.[0] ?? null;

  function pickWorkspace(id: string): void {
    if (id === activeId) return;
    setWorkspaceCookie(id);
    setActiveId(id);
    // Invalidate everything — the next paint of any per-workspace query
    // refetches with the new X-Workspace-Id header.
    void qc.invalidateQueries();
    router.refresh();
  }

  if (workspaces.isLoading) {
    return (
      <div className="flex h-11 items-center gap-2 border-b px-3">
        <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
        <span className="text-xs text-muted-foreground">Loading…</span>
      </div>
    );
  }

  if (!active) {
    return (
      <div className="border-b px-3 py-2.5">
        <Link
          href="/onboarding/workspace"
          className="flex items-center gap-2 text-sm font-medium text-foreground hover:underline"
        >
          <Plus className="h-4 w-4" />
          Create your first workspace
        </Link>
      </div>
    );
  }

  // Linear-style switcher: tiny muted "Workspace" label, name in normal weight,
  // small chevron — no big visual block. Whole thing fits a 44px header row.
  return (
    <div className="border-b px-2 py-2">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            className="h-auto w-full justify-between gap-2 px-2 py-1.5 text-left"
            aria-label="Switch workspace"
          >
            <span className="flex min-w-0 items-center gap-2">
              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary text-[11px] font-semibold text-primary-foreground">
                {active.name.trim().slice(0, 1).toUpperCase() || 'W'}
              </span>
              <span className="truncate text-sm font-semibold text-foreground">{active.name}</span>
            </span>
            <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-56">
          <DropdownMenuLabel className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">Your workspaces</DropdownMenuLabel>
          {(workspaces.data ?? []).map((w) => {
            const isActive = w.id === active.id;
            return (
              <DropdownMenuItem
                key={w.id}
                onSelect={() => pickWorkspace(w.id)}
                className={cn('flex items-center gap-2', isActive && 'font-semibold')}
              >
                <span className="flex-1 truncate">{w.name}</span>
                {isActive ? <Check className="h-4 w-4 text-primary" aria-hidden /> : null}
              </DropdownMenuItem>
            );
          })}
          <DropdownMenuSeparator />
          <div className="px-2 py-1.5 text-[11px] text-muted-foreground">
            {limits.isLoading ? (
              'Checking plan…'
            ) : limits.plan ? (
              <>
                Plan <span className="font-semibold capitalize text-foreground">{limits.plan}</span> · {limits.current}/{limits.max} workspaces
              </>
            ) : (
              'Plan unknown'
            )}
          </div>
          <DropdownMenuItem asChild disabled={!limits.canCreate}>
            <Link
              href="/onboarding/workspace"
              className={cn('flex items-center gap-2', !limits.canCreate && 'pointer-events-none opacity-50')}
              aria-disabled={!limits.canCreate}
            >
              <Plus className="h-4 w-4" />
              {limits.canCreate ? 'Create workspace' : 'Plan limit reached'}
            </Link>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
