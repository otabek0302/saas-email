'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Download,
  Inbox,
  LayoutDashboard,
  LogOut,
  Plug,
  Settings,
} from 'lucide-react';
import { AppShellProviders } from '@/shared/components/app-shell-providers';
import { SidebarNav, type SidebarNavItem } from '@/shared/components/sidebar-nav';
import { ThemeToggle } from '@/shared/components/theme-toggle';
import { TrialBanner } from '@/shared/components/trial-banner';
import { PlanBadge } from '@/shared/components/plan-badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useSession } from '@/features/auth/hooks/use-session';
import { useSignout } from '@/features/auth/hooks/use-auth';
import { useMyWorkspaces } from '@/features/workspace/hooks/use-workspace';
import { useOnboardingState } from '@/features/workspace/hooks/use-onboarding-state';
import { usePlan } from '@/features/billing/hooks/use-plan';
import { WorkspaceSwitcher } from '@/features/workspace/components/WorkspaceSwitcher';
import type { SessionUser } from '@/features/auth/api/client';
import { cn } from '@/shared/lib/utils';

const PLAN_TONE: Record<string, string> = {
  trial: 'border-amber-400/40 bg-amber-400/10 text-amber-600 dark:text-amber-400',
  free: 'border-muted bg-muted/30 text-muted-foreground',
  pro: 'border-primary/40 bg-primary/10 text-primary',
  enterprise: 'border-violet-500/40 bg-violet-500/10 text-violet-600 dark:text-violet-400',
  custom: 'border-violet-500/40 bg-violet-500/10 text-violet-600 dark:text-violet-400',
};

// User-facing sidebar — matches the client spec
// (docs/PromptLab_Trial_Group_Instructions.md). `/data` and `/rules` were
// over-spec experiments; routes still exist on disk for an admin / future
// generic-email surface, but are hidden from the user nav.
const NAV: readonly SidebarNavItem[] = [
  { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { label: 'Inbox', href: '/inbox', icon: Inbox },
  { label: 'Exports', href: '/exports', icon: Download },
  { label: 'Integrations', href: '/integrations', icon: Plug },
  { label: 'Settings', href: '/settings', icon: Settings },
];

// Workspaces are an internal data-scoping concept only — the spec
// (PromptLab_Trial_Group_Instructions.md) treats this as a single-user
// app. We still auto-create one workspace per user server-side and
// expose its id via the `promptlab_workspace_id` cookie so feature
// clients can attach `X-Workspace-Id` headers. The UI does NOT show
// a workspace switcher.

// 3-day trial default. Real plan + trial-end come from the billing
// connector hook later.
const TRIAL_DURATION_MS = 3 * 86_400_000;

function displayNameOf(user: SessionUser | null): string {
  if (!user) return '';
  const composed = `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim();
  return composed.length > 0 ? composed : user.email;
}

function initialsOf(name: string, email: string): string {
  const source = name || email;
  const parts = source.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '';
  return (first + last).toUpperCase() || '?';
}

/**
 * Inner shell that consumes the QueryClient + Tooltip + Theme providers
 * set up by <AppShellProviders/>. Lives inside the providers so
 * `useSession()` and `useSignout()` resolve their context correctly.
 */
function DashboardShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, workspaceId, isLoading } = useSession();
  const signout = useSignout();
  const workspacesQuery = useMyWorkspaces();

  // Post-signup onboarding gate. If the user has zero workspaces, route
  // them to /onboarding/workspace so they can name their first one. The
  // onboarding page itself is exempt to avoid an infinite redirect loop.
  const onboarding = useOnboardingState({ enabled: !isLoading && Boolean(user) });
  React.useEffect(() => {
    if (!user || onboarding.isLoading || !onboarding.data) return;
    if (!onboarding.data.needsWorkspace) return;
    if (pathname?.startsWith('/onboarding')) return;
    router.replace('/onboarding/workspace');
  }, [user, onboarding.isLoading, onboarding.data, pathname, router]);

  // Self-heal stale workspace cookie. If the cookie carries a workspace id
  // that's NOT in the signed-in user's `/api/workspaces` list (e.g. left
  // over from a different user's session), drop it on the floor and use
  // the first workspace the API returned. This prevents the 403 storm
  // that happens when the API rejects every request because the cookie's
  // workspace id belongs to someone else.
  const ownedIds = React.useMemo(
    () => new Set((workspacesQuery.data ?? []).map((w) => w.id)),
    [workspacesQuery.data],
  );
  const cookieIsOwned = workspaceId && ownedIds.has(workspaceId);
  const activeWorkspaceId =
    (cookieIsOwned ? workspaceId : null) ??
    workspacesQuery.data?.[0]?.id ??
    null;

  // Write the active workspace id to a non-HttpOnly cookie so feature
  // clients can attach `X-Workspace-Id` headers without prop-drilling.
  React.useEffect(() => {
    if (activeWorkspaceId && typeof document !== 'undefined') {
      const secure = window.location.protocol === 'https:' ? '; Secure' : '';
      const oneMonth = 30 * 24 * 60 * 60;
      document.cookie =
        `promptlab_workspace_id=${encodeURIComponent(activeWorkspaceId)}; Path=/; Max-Age=${oneMonth}; SameSite=Lax${secure}`;
    }
  }, [activeWorkspaceId]);

  const name = displayNameOf(user);
  const email = user?.email ?? '';
  const initials = initialsOf(name, email);

  const planQuery = usePlan();
  const livePlan = planQuery.data?.plan ?? null;
  const liveTrialEndsAt = planQuery.data?.trial_ends_at ?? null;

  // Fallback trial window for the banner when the billing endpoint hasn't
  // resolved yet (also covers the OFFLINE/mock dev path).
  const fallbackTrialEndsAt = React.useMemo(
    () => new Date(Date.now() + TRIAL_DURATION_MS).toISOString(),
    [],
  );
  const plan = livePlan ?? 'trial';
  const trialEndsAt = liveTrialEndsAt ?? fallbackTrialEndsAt;

  async function handleSignOut() {
    try {
      await signout.mutateAsync();
    } catch {
      // Still navigate — token-store was cleared by the mutation's onSuccess.
    }
    router.push('/sign-in');
  }

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <aside
        aria-label="App navigation"
        className="hidden h-full w-64 shrink-0 flex-col border-r border-border/60 bg-card/50 md:flex"
      >
        {/* Top: workspace switcher (replaces the static brand wordmark) */}
        <WorkspaceSwitcher />

        {/* Middle: primary navigation */}
        <div className="flex-1 overflow-y-auto p-3">
          <SidebarNav items={NAV} />
        </div>

        {/* Bottom: profile + sign-out */}
        <div className="flex flex-col gap-1 border-t border-border/60 p-3">
          {isLoading ? (
            <div className="flex items-center gap-3 px-2 py-2">
              <Skeleton className="h-9 w-9 rounded-full" />
              <div className="flex flex-1 flex-col gap-1">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-3 w-32" />
              </div>
            </div>
          ) : (
            <Link
              href="/profile/view"
              className={cn(
                'flex items-center gap-3 rounded-md px-2 py-2 text-sm transition-colors',
                'hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              )}
              aria-label="View profile"
            >
              <Avatar className="h-9 w-9">
                <AvatarFallback>{initials}</AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-sm font-medium text-foreground">
                    {name || 'Profile'}
                  </p>
                  {livePlan ? (
                    <span
                      className={cn(
                        'shrink-0 rounded-full border px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide',
                        PLAN_TONE[livePlan] ?? PLAN_TONE['free'],
                      )}
                      aria-label={`Current plan: ${livePlan}`}
                    >
                      {livePlan}
                    </span>
                  ) : null}
                </div>
                <p className="truncate text-xs text-muted-foreground">{email}</p>
              </div>
            </Link>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="justify-start gap-2 text-destructive hover:bg-destructive/10 hover:text-destructive focus-visible:ring-destructive"
            onClick={handleSignOut}
            disabled={signout.isPending}
            aria-label="Sign out"
          >
            <LogOut className="h-4 w-4" aria-hidden />
            {signout.isPending ? 'Signing out…' : 'Sign out'}
          </Button>
        </div>
      </aside>

      <div className="flex h-full flex-1 flex-col overflow-hidden">
        <TrialBanner plan={plan} trialEndsAt={trialEndsAt} />
        <header className="flex h-12 shrink-0 items-center justify-end gap-2 border-b border-border/60 bg-background/80 px-4 backdrop-blur">
          <PlanBadge />
          <ThemeToggle />
        </header>
        <main className="flex-1 overflow-y-auto">{children}</main>
      </div>
    </div>
  );
}

/**
 * Authenticated `/dashboard` route group shell. Auth boundary is enforced
 * by `apps/web/src/middleware.ts`; this layout trusts that it ran.
 */
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppShellProviders>
      <DashboardShell>{children}</DashboardShell>
    </AppShellProviders>
  );
}
