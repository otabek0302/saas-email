'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { useSession } from '@/features/auth/hooks/use-session';
import { cn } from '@/shared/lib/utils';

/**
 * Sidebar entry that surfaces `/admin` from the dashboard nav for users
 * who hold the ADMIN or SUPER_ADMIN platform role.
 *
 * The dashboard layout is owned by another concurrent agent; this
 * component is a drop-in element that the consolidation pass can mount
 * just above the profile tile in `(dashboard)/layout.tsx`. We avoid
 * editing that file directly so the layout owner's diff stays clean.
 *
 * Behaviour:
 *  - Renders nothing when the session is loading or the user is not an
 *    admin — there is no flicker for regular users.
 *  - Highlights itself when the current path lives under `/admin`.
 */

interface SessionUserMaybeRole {
  role?: 'USER' | 'ADMIN' | 'SUPER_ADMIN';
}

export function AdminSidebarEntry({ className }: { className?: string }): React.JSX.Element | null {
  const pathname = usePathname() ?? '';
  const { user, isLoading } = useSession();

  if (isLoading || !user) return null;
  const role = (user as SessionUserMaybeRole).role;
  if (role !== 'ADMIN' && role !== 'SUPER_ADMIN') return null;

  const active = pathname === '/admin' || pathname.startsWith('/admin/');

  return (
    <Link
      href="/admin"
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
        active
          ? 'bg-primary/10 text-primary'
          : 'text-muted-foreground hover:bg-muted hover:text-foreground',
        className,
      )}
    >
      <ShieldCheck className="h-4 w-4" aria-hidden />
      <span>Admin</span>
    </Link>
  );
}
