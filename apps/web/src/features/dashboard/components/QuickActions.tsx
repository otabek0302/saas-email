/**
 * QuickActions — 3 primary CTAs on the dashboard.
 *
 * Worker spec §6: "Connect mailbox · Create export · View needs-review".
 * Each action uses the unified dashboard card shell so it aligns with
 * SummaryCard / TrialStateCard in the dashboard grid.
 */
import Link from 'next/link';
import { ArrowRight, Download, MailPlus, Search } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import { DASHBOARD_CARD_CLASS } from './SummaryCard';

interface Action {
  label: string;
  description: string;
  href: string;
  icon: LucideIcon;
  variant: 'primary' | 'default';
}

const ACTIONS: readonly Action[] = [
  {
    label: 'Connect mailbox',
    description: 'Gmail · Microsoft 365 · IMAP',
    href: '/integrations',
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
  // Linear-style quick action cards: flat, border only, no fill — the
  // "primary" variant gets a slightly stronger border tone instead of bg.
  return (
    <>
      {ACTIONS.map((action) => (
        <Link
          key={action.label}
          href={action.href}
          className={cn(
            'group block rounded-lg',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          )}
        >
          <article
            className={cn(
              DASHBOARD_CARD_CLASS,
              'transition-colors hover:bg-muted/40',
            )}
          >
            <header className="flex items-center justify-between">
              <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Quick action
              </span>
              <action.icon className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
            </header>
            <div className="flex-1">
              <p className="text-sm font-semibold text-foreground">{action.label}</p>
              <p className="mt-1 text-xs text-muted-foreground">{action.description}</p>
            </div>
            <footer className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
              Open
              <ArrowRight
                className="h-3 w-3 transition-transform group-hover:translate-x-0.5"
                aria-hidden
              />
            </footer>
          </article>
        </Link>
      ))}
    </>
  );
}
