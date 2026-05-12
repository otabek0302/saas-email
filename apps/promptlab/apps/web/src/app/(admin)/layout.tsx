'use client';

import * as React from 'react';
import {
  BarChart3,
  CreditCard,
  Flag,
  LayoutDashboard,
  Plug,
  ShieldCheck,
  Users,
  Workflow,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { AppShellProviders } from '@/shared/components/app-shell-providers';
import { BrandMark } from '@/shared/components/brand-mark';
import { SidebarNav, type SidebarNavItem } from '@/shared/components/sidebar-nav';
import { ThemeToggle } from '@/shared/components/theme-toggle';
import { UserMenu } from '@/shared/components/user-menu';

const ADMIN_NAV: readonly SidebarNavItem[] = [
  { label: 'Dashboard', href: '/admin', icon: LayoutDashboard },
  { label: 'Users', href: '/admin/users', icon: Users },
  { label: 'Workspaces', href: '/admin/workspaces', icon: Workflow },
  { label: 'Connectors', href: '/admin/connectors', icon: Plug },
  { label: 'Billing', href: '/admin/billing', icon: CreditCard },
  { label: 'Audit', href: '/admin/audit', icon: ShieldCheck },
  { label: 'Analytics', href: '/admin/analytics', icon: BarChart3 },
  { label: 'Feature Flags', href: '/admin/feature-flags', icon: Flag },
];

// Placeholder data — replaced when SUPER_ADMIN session wiring lands.
const PLACEHOLDER_ADMIN = {
  name: 'Platform admin',
  email: 'admin@trypromptlab.com',
};

/**
 * Platform admin shell. Restricted to PlatformRole = SUPER_ADMIN; the auth
 * check is enforced by `apps/web/src/middleware.ts`.
 */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppShellProviders>
      <div className="flex min-h-screen bg-background">
        <aside
          aria-label="Admin navigation"
          className="hidden w-64 shrink-0 flex-col border-r border-border/60 bg-card/50 md:flex"
        >
          <div className="flex h-16 items-center justify-between border-b border-border/60 px-4">
            <BrandMark href="/admin" />
            <Badge variant="warning" className="uppercase">
              Admin
            </Badge>
          </div>
          <div className="flex-1 overflow-y-auto p-3">
            <SidebarNav items={ADMIN_NAV} />
          </div>
        </aside>

        <div className="flex flex-1 flex-col">
          <header className="flex h-16 items-center justify-between border-b border-border/60 bg-background/80 px-4 backdrop-blur">
            <h1 className="text-sm font-semibold text-muted-foreground">PromptLab Admin</h1>
            <div className="flex items-center gap-2">
              <ThemeToggle />
              <UserMenu
                name={PLACEHOLDER_ADMIN.name}
                email={PLACEHOLDER_ADMIN.email}
                settingsHref="/admin"
                profileHref="/admin"
              />
            </div>
          </header>
          <main className="flex-1 overflow-y-auto">{children}</main>
        </div>
      </div>
    </AppShellProviders>
  );
}
