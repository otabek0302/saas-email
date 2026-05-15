/**
 * SummaryCard — single KPI card on the dashboard.
 *
 * Pure presentational; consumer supplies label, value, icon and an
 * optional href for "view more". Uses the unified dashboard card shell
 * (header / body / footer + equal-height min-h) so it lines up with
 * QuickActionCard and TrialStateCard.
 */
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/shared/lib/utils';

export const DASHBOARD_CARD_CLASS =
  'rounded-xl border bg-card p-6 flex flex-col gap-4 min-h-[180px] transition-colors';

interface SummaryCardProps {
  label: string;
  value: number | string;
  icon: LucideIcon;
  href?: string;
  hint?: string;
  emphasis?: 'default' | 'warning' | 'success';
}

const EMPHASIS_STYLES: Record<NonNullable<SummaryCardProps['emphasis']>, string> = {
  default: 'text-foreground',
  warning: 'text-warning',
  success: 'text-success',
};

export function SummaryCard({
  label,
  value,
  icon: Icon,
  href,
  hint,
  emphasis = 'default',
}: SummaryCardProps) {
  const content = (
    <article
      className={cn(
        DASHBOARD_CARD_CLASS,
        href && 'cursor-pointer hover:border-primary/40 hover:bg-muted/30',
      )}
    >
      <header className="flex items-center justify-between">
        <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          {label}
        </span>
        <Icon className="h-4 w-4 text-muted-foreground" aria-hidden />
      </header>
      <div className="flex-1">
        <p className={cn('text-3xl font-semibold tabular-nums', EMPHASIS_STYLES[emphasis])}>
          {value}
        </p>
        {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
      </div>
      {href && (
        <footer className="flex items-center gap-1 text-xs font-medium text-primary">
          View details
          <ArrowRight className="h-3 w-3" aria-hidden />
        </footer>
      )}
    </article>
  );
  if (href) {
    return (
      <Link
        href={href}
        className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {content}
      </Link>
    );
  }
  return content;
}
