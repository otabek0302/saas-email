'use client';

import * as React from 'react';
import { AppShellProviders } from '@/shared/components/app-shell-providers';
import { AdminSidebar } from '@/features/admin/components/admin-sidebar';
import { AdminRoleGate } from '@/features/admin/components/role-gate';

/**
 * Authenticated `/admin/*` shell — full-height sidebar on the left,
 * scrollable content column on the right.
 *
 * Auth is enforced by `apps/web/src/middleware.ts` (see the consolidation
 * note in the report for the ADMIN_PREFIXES regression). This layout
 * adds a defence-in-depth client check via {@link AdminRoleGate}: if the
 * session is missing the admin role we bounce back to /dashboard.
 *
 * The sidebar role is sourced from the session so SUPER_ADMIN-only
 * entries only render for SUPER_ADMINs.
 */
function AdminShell({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <AdminRoleGate>
      {({ role }) => (
        <div className="flex h-screen overflow-hidden bg-background">
          <aside
            aria-label="Admin navigation"
            className="hidden h-full w-60 shrink-0 flex-col border-r border-border/60 bg-card/50 md:flex"
          >
            <AdminSidebar role={role} />
          </aside>

          <div className="flex h-full flex-1 flex-col overflow-hidden">
            <header className="flex h-12 shrink-0 items-center justify-between border-b border-border/60 bg-background/80 px-6 backdrop-blur">
              <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                Admin
              </span>
              <span className="text-xs text-muted-foreground">{role}</span>
            </header>
            <main className="flex-1 overflow-y-auto px-6 py-6">{children}</main>
          </div>
        </div>
      )}
    </AdminRoleGate>
  );
}

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <AppShellProviders>
      <AdminShell>{children}</AdminShell>
    </AppShellProviders>
  );
}
