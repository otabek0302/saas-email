'use client';

import * as React from 'react';
import Link from 'next/link';
import { differenceInCalendarDays, differenceInHours } from 'date-fns';
import { AlertTriangle, Sparkles, X } from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/components/ui/button';

export interface TrialBannerProps extends React.HTMLAttributes<HTMLDivElement> {
  plan: string;
  /** ISO-8601 date string. */
  trialEndsAt: string | null | undefined;
  /**
   * Subscription status from `/billing/plan`. When provided, the 2-hour
   * urgent banner is gated on `status === 'trialing'` so we don't show it
   * to canceled / past-due workspaces that happen to have a stale
   * `trialEndsAt` value.
   */
  status?: 'trialing' | 'active' | 'canceled' | 'past_due' | 'incomplete' | string;
  /** Pricing URL (default `/pricing`). */
  pricingHref?: string;
}

const DISMISS_STORAGE_KEY = 'promptlab_trial_banner_dismissed';
/** Banner tiers — same component, three visual states. */
const URGENT_HOURS_THRESHOLD = 2; // ≤ 2h → red bg + pulsing border, non-dismissable
const WARNING_HOURS_THRESHOLD = 24; // ≤ 24h → destructive tone, still dismissable

function todayKey(): string {
  // YYYY-MM-DD slice of an ISO date — stable across timezones for "today" check.
  return new Date().toISOString().slice(0, 10);
}

function readDismissedToday(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem(DISMISS_STORAGE_KEY);
    if (!raw) return false;
    // We store an ISO date; treat anything starting with today's YYYY-MM-DD as dismissed.
    return raw.slice(0, 10) === todayKey();
  } catch {
    return false;
  }
}

/**
 * Renders the PromptLab trial nag bar in one of three tones:
 *
 *   • Default  (>24h left)   "Trial ends in X days — choose a plan"
 *   • Warning  (≤24h left)   destructive tone, "Trial ends in N hours"
 *   • Urgent   (≤2h  left)   red + pulsing border, NOT dismissible
 *
 * Returns null when:
 *   - plan is not 'trial'
 *   - status is provided and not 'trialing' (paid / canceled users)
 *   - trialEndsAt is null/undefined or unparseable
 *   - trial already ended (negative time)
 *   - user dismissed the banner today AND we are NOT in the urgent
 *     (≤2h) tier — the urgent banner intentionally cannot be hidden
 *     since lockdown is imminent.
 */
export function TrialBanner({
  plan,
  trialEndsAt,
  status,
  pricingHref = '/pricing',
  className,
  ...props
}: TrialBannerProps) {
  const [dismissed, setDismissed] = React.useState<boolean>(false);

  // Read localStorage after mount to keep SSR output deterministic.
  React.useEffect(() => {
    if (readDismissedToday()) {
      setDismissed(true);
    }
  }, []);

  const handleDismiss = React.useCallback(() => {
    setDismissed(true);
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(DISMISS_STORAGE_KEY, new Date().toISOString());
    } catch {
      // localStorage unavailable — banner stays hidden for this session only.
    }
  }, []);

  if (plan !== 'trial' || !trialEndsAt) {
    return null;
  }
  // When the upstream subscription status is provided, gate on it. This
  // prevents flashing the urgent banner at a user whose subscription is
  // canceled but still carries a `trialEndsAt` timestamp on the row.
  if (status !== undefined && status !== 'trialing') {
    return null;
  }

  const endsAt = new Date(trialEndsAt);
  if (Number.isNaN(endsAt.getTime())) {
    return null;
  }

  const now = new Date();
  const hours = differenceInHours(endsAt, now);
  const days = differenceInCalendarDays(endsAt, now);

  // Trial already ended — the lockdown middleware should be redirecting
  // the user; render nothing here.
  if (hours < 0) {
    return null;
  }

  const isUrgent = hours <= URGENT_HOURS_THRESHOLD;
  const isWarning = !isUrgent && hours <= WARNING_HOURS_THRESHOLD;

  // Urgent banner is non-dismissable; dismiss state is ignored.
  if (dismissed && !isUrgent) {
    return null;
  }

  const label = (() => {
    if (isUrgent) {
      return `⚠️ Trial ends in ${hours} hour${hours === 1 ? '' : 's'} — choose a plan now`;
    }
    if (isWarning) {
      return `⚠️ Trial ends in ${hours} hour${hours === 1 ? '' : 's'} — choose a plan`;
    }
    return `Trial ends in ${days} ${days === 1 ? 'day' : 'days'} — choose a plan`;
  })();

  return (
    <div
      role={isUrgent || isWarning ? 'alert' : 'status'}
      aria-live={isUrgent ? 'assertive' : 'polite'}
      data-tone={isUrgent ? 'urgent' : isWarning ? 'warning' : 'default'}
      className={cn(
        'flex w-full items-center justify-between gap-4 border-b px-4 py-2 text-sm',
        // Default (>24h) tone
        !isWarning && !isUrgent &&
          'border-accent/30 bg-accent/10 text-foreground',
        // Warning (≤24h) tone — destructive but not pulsing
        isWarning &&
          'border-destructive/50 bg-destructive/10 text-destructive-foreground',
        // Urgent (≤2h) tone — red bg + pulsing border
        isUrgent &&
          'animate-pulse border-destructive bg-destructive text-destructive-foreground',
        className,
      )}
      {...props}
    >
      <span className="flex items-center gap-2 font-medium">
        {isUrgent || isWarning ? (
          <AlertTriangle className="h-4 w-4" aria-hidden />
        ) : (
          <Sparkles className="h-4 w-4 text-accent" aria-hidden />
        )}
        {label}
      </span>
      <div className="flex items-center gap-2">
        <Button
          asChild
          size="sm"
          variant={isUrgent ? 'secondary' : isWarning ? 'destructive' : 'accent'}
        >
          <Link href={pricingHref}>Choose a plan</Link>
        </Button>
        {/* Urgent banner is intentionally non-dismissable. */}
        {!isUrgent ? (
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dismiss trial banner"
            className={cn(
              'inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              isWarning
                ? 'text-destructive-foreground/80 hover:bg-destructive/20'
                : 'text-muted-foreground hover:bg-accent/20 hover:text-foreground',
            )}
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        ) : null}
      </div>
    </div>
  );
}
