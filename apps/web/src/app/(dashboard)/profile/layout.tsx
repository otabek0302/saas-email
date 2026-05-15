'use client';

/**
 * `/profile/*` shell living inside the dashboard route group.
 *
 * The dashboard layout (`apps/web/src/app/(dashboard)/layout.tsx`) already
 * provides the only app sidebar — this file MUST NOT introduce a second
 * vertical nav. Instead, profile sections render as a horizontal secondary
 * tab bar at the top of the page content.
 */

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useSession } from '@/features/auth/hooks/use-session';
import { cn } from '@/shared/lib/utils';

interface TabItem {
  readonly href: string;
  readonly label: string;
}

const TABS: readonly TabItem[] = [
  { href: '/profile/view', label: 'Overview' },
  { href: '/profile/edit', label: 'Edit profile' },
  { href: '/profile/password', label: 'Password' },
  { href: '/profile/security', label: 'Security' },
  { href: '/profile/logs', label: 'Activity logs' },
] as const;

function ProfileTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="Profile sections" className="border-b border-border">
      <ul className="flex flex-row gap-1 overflow-x-auto">
        {TABS.map((tab) => {
          const active =
            pathname === tab.href ||
            (tab.href !== '/profile/view' && pathname?.startsWith(tab.href));
          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'inline-flex items-center whitespace-nowrap border-b-2 px-3 py-2 text-sm transition-colors',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  active
                    ? 'border-foreground font-medium text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function ProfileGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const session = useSession();

  React.useEffect(() => {
    if (!session.isLoading && !session.user) {
      router.replace('/sign-in?next=/profile/view');
    }
  }, [session.isLoading, session.user, router]);

  if (session.isLoading) {
    return (
      <p className="text-sm text-muted-foreground" role="status">
        Loading your profile…
      </p>
    );
  }

  if (!session.user) {
    // Redirect is in flight — render nothing to avoid a flash.
    return null;
  }

  return <>{children}</>;
}

export default function ProfileLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex w-full max-w-6xl flex-col gap-6 px-6 py-6 lg:px-10">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Your profile
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage your account information, password, and security.
        </p>
      </header>
      <ProfileTabs />
      <section className="rounded-lg border border-border bg-card p-6">
        <ProfileGuard>{children}</ProfileGuard>
      </section>
    </div>
  );
}
