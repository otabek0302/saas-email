/**
 * TrialStateCard — countdown banner shown above the summary cards.
 *
 * Reads /api/billing/plan via the upstream summary endpoint. Worker spec
 * §6: "Trial countdown banner from shared/components". For now we use
 * an inline implementation; swap to a shared banner once
 * builder-7-billing-connector ships one.
 */
import Link from 'next/link';
import { AlertTriangle, Sparkles } from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/components/ui/button';
import type { TrialState } from '../types';

interface TrialStateCardProps {
  trial: TrialState;
}

export function TrialStateCard({ trial }: TrialStateCardProps) {
  if (trial.plan !== 'trial' && trial.status !== 'trialing') return null;

  const days = trial.days_remaining ?? 0;
  const urgent = days <= 3;

  return (
    <aside
      role="status"
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3',
        urgent
          ? 'border-warning/40 bg-warning/10'
          : 'border-primary/30 bg-primary/5',
      )}
    >
      <div className="flex items-center gap-3">
        {urgent ? (
          <AlertTriangle className="h-5 w-5 text-warning" aria-hidden />
        ) : (
          <Sparkles className="h-5 w-5 text-primary" aria-hidden />
        )}
        <div>
          <p className="text-sm font-medium text-foreground">
            {urgent
              ? `Your trial ends in ${days} day${days === 1 ? '' : 's'}`
              : `Trial active · ${days} day${days === 1 ? '' : 's'} remaining`}
          </p>
          <p className="text-xs text-muted-foreground">
            Upgrade to keep extracting after your trial ends.
          </p>
        </div>
      </div>
      <Button asChild size="sm" variant={urgent ? 'default' : 'outline'}>
        <Link href="/billing">Upgrade plan</Link>
      </Button>
    </aside>
  );
}
