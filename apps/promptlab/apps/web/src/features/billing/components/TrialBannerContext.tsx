'use client';

/**
 * Trial-status banner for the /billing page (TASK-033).
 *
 * Surfaces the trial countdown when `status === 'trialing'`. Visual is
 * separate from the global TrialBanner that lives in the (app) shell —
 * this one provides full context (days left, extension status, what
 * happens at conversion).
 */
import { differenceInCalendarDays, parseISO } from 'date-fns';
import { Clock, Sparkles } from 'lucide-react';

import { cn } from '@/shared/lib/utils';
import type { WorkspacePlan } from '../types';

interface TrialBannerContextProps {
  plan: WorkspacePlan;
  className?: string;
}

export function TrialBannerContext({ plan, className }: TrialBannerContextProps) {
  if (plan.status !== 'trialing' || !plan.trial_ends_at) {
    return null;
  }

  const daysLeft = Math.max(
    0,
    differenceInCalendarDays(parseISO(plan.trial_ends_at), new Date()),
  );

  const tone = daysLeft <= 2 ? 'urgent' : daysLeft <= 5 ? 'warning' : 'info';

  return (
    <aside
      className={cn(
        'flex items-start gap-3 rounded-lg border p-4',
        tone === 'urgent' && 'border-destructive/30 bg-destructive/5',
        tone === 'warning' && 'border-warning/40 bg-warning/5',
        tone === 'info' && 'border-primary/30 bg-primary/5',
        className,
      )}
      role="status"
    >
      <span
        className={cn(
          'mt-0.5 flex h-8 w-8 items-center justify-center rounded-full',
          tone === 'urgent' && 'bg-destructive/10 text-destructive',
          tone === 'warning' && 'bg-warning/15 text-warning',
          tone === 'info' && 'bg-primary/10 text-primary',
        )}
        aria-hidden
      >
        {tone === 'info' ? (
          <Sparkles className="h-4 w-4" />
        ) : (
          <Clock className="h-4 w-4" />
        )}
      </span>
      <div className="flex flex-col gap-1">
        <p className="text-sm font-medium text-foreground">
          {daysLeft === 0
            ? 'Your free trial ends today'
            : `${daysLeft} day${daysLeft === 1 ? '' : 's'} left in your Pro trial`}
        </p>
        <p className="text-xs text-muted-foreground">
          {plan.trial_extension_used
            ? 'Your one-time 7-day extension has been used. Pick a plan below to keep AI-parsing active after the trial ends.'
            : 'Connect your first mailbox to automatically get a 7-day extension. Then pick a plan below before billing kicks in.'}
        </p>
      </div>
    </aside>
  );
}
