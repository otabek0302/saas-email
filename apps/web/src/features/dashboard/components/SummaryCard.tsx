/**
 * SummaryCard — single KPI card on the dashboard.
 *
 * Pure presentational; consumer supplies label, value, icon and an
 * optional href for "view more". 4 of these render at the top of the
 * dashboard per worker spec.
 */
import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/shared/lib/utils';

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
        'flex flex-col gap-2 rounded-lg border border-border bg-card p-5 transition-colors',
        href && 'cursor-pointer hover:border-primary/40 hover:bg-muted/30',
      )}
    >
      <header className="flex items-center justify-between">
        <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          {label}
        </span>
        <Icon className="h-4 w-4 text-muted-foreground" aria-hidden />
      </header>
      <p className={cn('text-3xl font-semibold tabular-nums', EMPHASIS_STYLES[emphasis])}>
        {value}
      </p>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </article>
  );
  if (href) {
    return (
      <Link
        href={href}
        className="block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {content}
      </Link>
    );
  }
  return content;
}
