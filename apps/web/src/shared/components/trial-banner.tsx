'use client';

import * as React from 'react';
import Link from 'next/link';
import { differenceInCalendarDays } from 'date-fns';
import { Sparkles } from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/components/ui/button';

export interface TrialBannerProps extends React.HTMLAttributes<HTMLDivElement> {
  plan: string;
  /** ISO-8601 date string. */
  trialEndsAt: string | null | undefined;
  /** Pricing URL (default `/pricing`). */
  pricingHref?: string;
}

/**
 * Renders the standard PromptLab trial nag bar.
 *
 * Spec exactly: "Trial ends in X days — Choose a plan".
 *
 * Returns null when:
 * - plan is not 'trial'
 * - trialEndsAt is null/undefined
 * - trial has already ended (negative days)
 */
export function TrialBanner({
  plan,
  trialEndsAt,
  pricingHref = '/pricing',
  className,
  ...props
}: TrialBannerProps) {
  if (plan !== 'trial' || !trialEndsAt) {
    return null;
  }

  const endsAt = new Date(trialEndsAt);
  if (Number.isNaN(endsAt.getTime())) {
    return null;
  }

  const days = differenceInCalendarDays(endsAt, new Date());
  if (days < 0) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'flex w-full items-center justify-between gap-4 border-b border-accent/30 bg-accent/10 px-4 py-2 text-sm text-foreground',
        className,
      )}
      {...props}
    >
      <span className="flex items-center gap-2 font-medium">
        <Sparkles className="h-4 w-4 text-accent" />
        Trial ends in {days} days — Choose a plan
      </span>
      <Button asChild size="sm" variant="accent">
        <Link href={pricingHref}>Choose a plan</Link>
      </Button>
    </div>
  );
}
