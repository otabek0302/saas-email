'use client';

import * as React from 'react';
import {
  ClipboardList,
  Download,
  Inbox,
  LayoutDashboard,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import { AppShellProviders } from '@/shared/components/app-shell-providers';
import { BrandMark } from '@/shared/components/brand-mark';
import { SidebarNav, type SidebarNavItem } from '@/shared/components/sidebar-nav';
import { ThemeToggle } from '@/shared/components/theme-toggle';
import { TrialBanner } from '@/shared/components/trial-banner';
import { UserMenu } from '@/shared/components/user-menu';
import { WorkspaceSwitcher, type Workspace } from '@/shared/components/workspace-switcher';

const NAV: readonly SidebarNavItem[] = [
  { label: 'Dashboard', href: '/app', icon: LayoutDashboard },
  { label: 'Inbox', href: '/app/inbox', icon: Inbox },
  { label: 'Exports', href: '/app/exports', icon: Download },
  { label: 'Audit', href: '/app/audit', icon: ShieldCheck },
  { label: 'Settings', href: '/app/settings', icon: Settings },
];

// Placeholder data — full auth/session wiring comes in TASK-013.
const PLACEHOLDER_WORKSPACES: readonly Workspace[] = [
  { id: 'default', name: 'My workspace' },
];

const PLACEHOLDER_USER = {
  name: 'You',
  email: 'you@example.com',
  plan: 'trial',
  trialEndsAt: new Date(Date.now() + 14 * 86_400_000).toISOString(),
};

/**
 * Authenticated `/app` shell — sidebar + top bar + trial banner + main slot.
 *
 * Auth boundary is enforced by `apps/web/src/middleware.ts`; this layout
 * trusts that it ran. Session-wired data (workspaces, user identity, plan)
 * arrives via TASK-013 and replaces the placeholder constants above.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppShellProviders>
      <div className="flex min-h-screen bg-background">
        <aside
          aria-label="App navigation"
          className="hidden w-64 shrink-0 flex-col border-r border-border/60 bg-card/50 md:flex"
        >
          <div className="flex h-16 items-center border-b border-border/60 px-4">
            <BrandMark href="/app" />
          </div>
          <div className="flex-1 overflow-y-auto p-3">
            <SidebarNav items={NAV} />
          </div>
          <div className="border-t border-border/60 p-3">
            <p className="px-2 text-xs text-muted-foreground">
              <ClipboardList className="mr-1 inline h-3 w-3" />
              {PLACEHOLDER_USER.plan}
            </p>
          </div>
        </aside>

        <div className="flex flex-1 flex-col">
          <TrialBanner
            plan={PLACEHOLDER_USER.plan}
            trialEndsAt={PLACEHOLDER_USER.trialEndsAt}
          />
          <header className="flex h-16 items-center justify-between border-b border-border/60 bg-background/80 px-4 backdrop-blur">
            <WorkspaceSwitcher workspaces={PLACEHOLDER_WORKSPACES} activeId="default" />
            <div className="flex items-center gap-2">
              <ThemeToggle />
              <UserMenu name={PLACEHOLDER_USER.name} email={PLACEHOLDER_USER.email} />
            </div>
          </header>
          <main className="flex-1 overflow-y-auto">{children}</main>
        </div>
      </div>
    </AppShellProviders>
  );
}
