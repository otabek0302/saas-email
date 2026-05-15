/**
 * TrialStateCard — countdown banner shown above the summary cards.
 *
 * Reads /api/billing/plan via the upstream summary endpoint. Uses the
 * unified dashboard card shell (header / body / footer + equal-height
 * min-h) so it aligns with SummaryCard / QuickAction cards.
 */
import Link from 'next/link';
import { AlertTriangle, Sparkles } from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/components/ui/button';
import type { TrialState } from '../types';
import { DASHBOARD_CARD_CLASS } from './SummaryCard';

interface TrialStateCardProps {
  trial: TrialState;
}

export function TrialStateCard({ trial }: TrialStateCardProps) {
  if (trial.plan !== 'trial' && trial.status !== 'trialing') return null;

  const days = trial.days_remaining ?? 0;
  const urgent = days <= 3;
  const Icon = urgent ? AlertTriangle : Sparkles;

  // Linear-style trial card: flat surface, single hairline border. No fill —
  // urgent state communicates via the icon + text color, not a colored bg.
  return (
    <article role="status" className={DASHBOARD_CARD_CLASS}>
      <header className="flex items-center justify-between">
        <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
          Trial status
        </span>
        <Icon
          className={cn('h-3.5 w-3.5', urgent ? 'text-destructive' : 'text-muted-foreground')}
          aria-hidden
        />
      </header>
      <div className="flex-1">
        <p className={cn('text-sm font-semibold', urgent ? 'text-destructive' : 'text-foreground')}>
          {urgent
            ? `Trial ends in ${days} day${days === 1 ? '' : 's'}`
            : `Trial active · ${days} day${days === 1 ? '' : 's'} remaining`}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Upgrade to keep extracting after your trial ends.
        </p>
      </div>
      <footer>
        <Button asChild size="sm" variant={urgent ? 'default' : 'outline'}>
          <Link href="/pricing">Choose a plan</Link>
        </Button>
      </footer>
    </article>
  );
}
