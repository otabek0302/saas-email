'use client';

/**
 * Plan + trial-countdown badge. Mounted in the dashboard top header.
 *
 * Reads from `useDashboardSummary().trial`. Clicking the pill goes to the
 * pricing page (per spec — "Choose a plan").
 *
 * Spec: PromptLab_Trial_Group_Instructions.md §1 — 3-day trial countdown.
 *
 * Display tiers:
 *   - > 24h left  → "Trial · N days left"
 *   - 1–24h left  → "Trial · Nh left"          (red tone — destructive)
 *   - 0h left     → "Trial ended"               (lockdown redirect imminent)
 */

import * as React from 'react';
import Link from 'next/link';
import { differenceInHours } from 'date-fns';
import { Sparkles } from 'lucide-react';
import { useDashboardSummary } from '@/features/dashboard/hooks/use-dashboard-summary';
import { cn } from '@/shared/lib/utils';

export function PlanBadge({ className }: { className?: string }) {
  const { data, isLoading } = useDashboardSummary();
  const trial = data?.trial ?? null;

  // Hooks must run on every render in the same order. Compute the hours-
  // remaining derived value above any early returns so React's hook
  // accounting stays stable across loading/loaded transitions (the
  // previous version called useMemo after `if (isLoading) return null`,
  // which triggered React error #310 the moment isLoading flipped).
  const hours = React.useMemo(() => {
    const endsAt = trial?.trial_ends_at;
    if (!endsAt) return null;
    const parsed = new Date(endsAt);
    if (Number.isNaN(parsed.getTime())) return null;
    return differenceInHours(parsed, new Date());
  }, [trial?.trial_ends_at]);

  if (isLoading) return null;
  // No trial info → user is either Free (no countdown to show) or on a
  // paid plan. In both cases we hide the badge to keep the header quiet.
  if (!trial) return null;

  const days = trial.days_remaining ?? 0;

  const isUrgent = hours !== null && hours >= 0 && hours < 24;
  const isEnded =
    (hours !== null && hours < 0) || (hours === null && days <= 0);

  const label = (() => {
    if (isEnded) return 'Trial ended';
    if (isUrgent && hours !== null) {
      return `${hours}h left`;
    }
    return `${days} day${days === 1 ? '' : 's'} left`;
  })();

  // Linear-style: outline-only badge, no fill. Urgent state switches
  // border + text to destructive but stays flat (no shadow / fill).
  return (
    <Link
      href="/pricing"
      className={cn(
        'group inline-flex items-center gap-1.5 rounded-md border bg-transparent px-2 py-1 text-xs font-medium transition-colors',
        isUrgent || isEnded
          ? 'border-destructive/40 text-destructive hover:bg-destructive/5'
          : 'border-border text-muted-foreground hover:bg-muted hover:text-foreground',
        className,
      )}
      aria-label="View pricing plans"
      data-tone={isUrgent || isEnded ? 'urgent' : 'default'}
    >
      <Sparkles className="h-3.5 w-3.5" aria-hidden />
      <span className="hidden sm:inline">Trial · </span>
      <span>{label}</span>
    </Link>
  );
}
