'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ClipboardList,
  LayoutDashboard,
  Lock,
  ShieldCheck,
  Sparkles,
  Users,
  Workflow,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/shared/lib/utils';

/**
 * Admin shell sidebar — a domain-grouped vertical nav distinct from
 * the workspace dashboard sidebar.
 *
 * Pattern mirrored (not copied) from the sitora-tours admin shell:
 * grouped sections + active-state highlighting + a brand block at the
 * top and a small footer at the bottom. Visibility of the SUPER_ADMIN
 * entry is gated by the caller's `role` prop so a regular ADMIN never
 * sees the route in their nav.
 */

export type AdminNavRole = 'ADMIN' | 'SUPER_ADMIN';

interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  /** Minimum role required to see this item. */
  minRole: AdminNavRole;
}

interface NavSection {
  heading: string;
  items: ReadonlyArray<NavItem>;
}

const SECTIONS: ReadonlyArray<NavSection> = [
  {
    heading: 'Overview',
    items: [
      { label: 'Dashboard', href: '/admin', icon: LayoutDashboard, minRole: 'ADMIN' },
    ],
  },
  {
    heading: 'People',
    items: [
      { label: 'Users', href: '/admin/users', icon: Users, minRole: 'ADMIN' },
      { label: 'Workspaces', href: '/admin/workspaces', icon: Workflow, minRole: 'ADMIN' },
    ],
  },
  {
    heading: 'System',
    items: [
      { label: 'Audit log', href: '/admin/audit', icon: ClipboardList, minRole: 'ADMIN' },
      {
        label: 'Feature flags',
        href: '/admin/feature-flags',
        icon: Sparkles,
        minRole: 'ADMIN',
      },
    ],
  },
  {
    heading: 'Platform',
    items: [
      { label: 'Super admin', href: '/admin/super', icon: Lock, minRole: 'SUPER_ADMIN' },
    ],
  },
];

function isActive(currentPath: string, href: string): boolean {
  if (href === '/admin') {
    return currentPath === '/admin';
  }
  return currentPath === href || currentPath.startsWith(`${href}/`);
}

function roleSatisfies(actual: AdminNavRole, required: AdminNavRole): boolean {
  if (required === 'ADMIN') return actual === 'ADMIN' || actual === 'SUPER_ADMIN';
  return actual === 'SUPER_ADMIN';
}

export interface AdminSidebarProps {
  role: AdminNavRole;
}

export function AdminSidebar({ role }: AdminSidebarProps): React.JSX.Element {
  const pathname = usePathname() ?? '/admin';

  return (
    <nav
      aria-label="Admin navigation"
      className="flex h-full flex-col gap-1 overflow-y-auto px-2.5 py-3"
    >
      <Link
        href="/admin"
        className="mb-3 flex items-center gap-2 px-2.5 py-1.5"
        aria-label="Admin home"
      >
        <ShieldCheck
          className="h-4 w-4 text-primary"
          aria-hidden
        />
        <span className="text-sm font-semibold tracking-tight text-foreground">
          PromptLab Admin
        </span>
      </Link>

      {SECTIONS.map((section) => {
        const visibleItems = section.items.filter((item) =>
          roleSatisfies(role, item.minRole),
        );
        if (visibleItems.length === 0) return null;
        return (
          <div key={section.heading} className="flex flex-col gap-1">
            <p className="mt-3 mb-0.5 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              {section.heading}
            </p>
            <ul className="flex flex-col gap-1">
              {visibleItems.map((item) => {
                const active = isActive(pathname, item.href);
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] transition-colors',
                        'focus:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                        active
                          ? 'bg-primary/10 font-medium text-primary'
                          : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden />
                      <span>{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}

      <div className="mt-auto pt-4">
        <Link
          href="/dashboard"
          className="flex items-center gap-2 rounded-md px-2.5 py-1.5 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          ← Back to workspace
        </Link>
      </div>
    </nav>
  );
}
