/**
 * QuickActions — 3 primary CTAs on the dashboard.
 *
 * Worker spec §6: "Connect mailbox · Create export · View needs-review".
 * Renders as a horizontal card group; uses Link so the buttons remain
 * server-component-friendly (no need to bump everything to client).
 */
import Link from 'next/link';
import { ArrowRight, Download, MailPlus, Search } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/shared/lib/utils';

interface Action {
  label: string;
  description: string;
  href: string;
  icon: LucideIcon;
  variant: 'primary' | 'default';
}

const ACTIONS: Action[] = [
  {
    label: 'Connect mailbox',
    description: 'Gmail · Microsoft 365 · IMAP',
    href: '/settings/integrations',
    icon: MailPlus,
    variant: 'primary',
  },
  {
    label: 'Create export',
    description: 'CSV · XLSX · JSON · ZIP',
    href: '/exports/new',
    icon: Download,
    variant: 'default',
  },
  {
    label: 'View needs-review',
    description: 'Records awaiting confirmation',
    href: '/inbox/extracted?status=needs-review',
    icon: Search,
    variant: 'default',
  },
];

export function QuickActions() {
  return (
    <section
      aria-label="Quick actions"
      className="grid grid-cols-1 gap-3 sm:grid-cols-3"
    >
      {ACTIONS.map((action) => (
        <Link
          key={action.label}
          href={action.href}
          className={cn(
            'group flex items-center justify-between gap-3 rounded-lg border p-4 transition-colors',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            action.variant === 'primary'
              ? 'border-primary/30 bg-primary/5 hover:bg-primary/10'
              : 'border-border bg-card hover:bg-muted/40',
          )}
        >
          <div className="flex items-center gap-3">
            <action.icon
              className={cn(
                'h-5 w-5',
                action.variant === 'primary' ? 'text-primary' : 'text-muted-foreground',
              )}
              aria-hidden
            />
            <div>
              <p className="text-sm font-medium text-foreground">{action.label}</p>
              <p className="text-xs text-muted-foreground">{action.description}</p>
            </div>
          </div>
          <ArrowRight
            className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5"
            aria-hidden
          />
        </Link>
      ))}
    </section>
  );
}
