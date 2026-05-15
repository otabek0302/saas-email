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

  return (
    <article
      role="status"
      className={cn(
        DASHBOARD_CARD_CLASS,
        urgent ? 'border-warning/40 bg-warning/10' : 'border-primary/30 bg-primary/5',
      )}
    >
      <header className="flex items-center justify-between">
        <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Trial status
        </span>
        <Icon
          className={cn('h-4 w-4', urgent ? 'text-warning' : 'text-primary')}
          aria-hidden
        />
      </header>
      <div className="flex-1">
        <p className="text-base font-semibold text-foreground">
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
