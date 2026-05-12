'use client';

/**
 * Free plan card (TASK-033 / TASK-034).
 *
 * Self-contained per worker spec §2 HARD CONTRACT: feature list lives
 * INSIDE this file, not in a shared array iterated with `.map()`.
 *
 * Plan specs (worker §2):
 *   €0 perpetual · 1 mailbox · 100 AI-parsed/mo · 14-day retention ·
 *   CSV only · 1 seat · CTA "Current plan" (disabled if on Free).
 */
import { Sparkles } from 'lucide-react';

import { Button } from '@/components/ui/button';

import { PlanCard } from './PlanCard';

interface FreePlanCardProps {
  /** True when the workspace currently sits on the Free plan. */
  isCurrent?: boolean;
  /**
   * Variant — on /pricing (public) we route to /signup; on /billing we
   * show a disabled "Current plan" or a "Downgrade" affordance.
   */
  variant: 'pricing' | 'billing';
  onDowngrade?: () => void;
}

const FREE_FEATURES = [
  '1 connected mailbox',
  '100 AI-parsed emails / month',
  '14-day data retention',
  'CSV export only',
  '1 user seat',
  'Community support',
] as const;

export function FreePlanCard({
  isCurrent = false,
  variant,
  onDowngrade,
}: FreePlanCardProps) {
  const cta = (() => {
    if (variant === 'pricing') {
      return (
        <Button asChild variant="outline" className="w-full">
          <a href="/sign-up?plan=free">Get started — free</a>
        </Button>
      );
    }
    if (isCurrent) {
      return (
        <Button type="button" variant="outline" className="w-full" disabled>
          Current plan
        </Button>
      );
    }
    return (
      <Button
        type="button"
        variant="outline"
        className="w-full"
        onClick={onDowngrade}
      >
        Downgrade to Free
      </Button>
    );
  })();

  return (
    <PlanCard
      icon={<Sparkles aria-hidden />}
      name="Free"
      description="Try the parser on a single mailbox at zero cost, forever."
      price="€0"
      priceSubLabel="Forever — no card required"
      features={FREE_FEATURES}
      cta={cta}
      isCurrent={isCurrent}
    />
  );
}
