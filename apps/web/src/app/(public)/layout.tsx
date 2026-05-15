import * as React from 'react';
import { AppShellProviders } from '@/shared/components/app-shell-providers';
import { PublicHeader } from '@/features/marketing/components/PublicHeader';

/**
 * Public shell.
 *
 * The {@link PublicHeader} is a client component that auto-hides itself
 * on auth routes (/signin, /signup, /forgot-password, /reset-password,
 * /verify-email, /invite/*). Marketing pages mount their own Footer
 * inside page.tsx so we don't duplicate the chrome here.
 */
export default function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AppShellProviders>
      <div className="flex min-h-screen flex-col bg-background">
        <PublicHeader />
        <main className="flex-1">{children}</main>
      </div>
    </AppShellProviders>
  );
}
