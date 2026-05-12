'use client';

/**
 * Pro plan card (TASK-033 / TASK-034).
 *
 * Self-contained per worker spec §2 HARD CONTRACT.
 *
 * Plan specs (worker §2):
 *   €15/mo or €150/yr · unlimited mailboxes · 5,000 AI-parsed/mo ·
 *   1y retention · CSV + XLSX · priority email · up to 3 seats.
 */
import { Zap } from 'lucide-react';

import { Button } from '@/components/ui/button';

import { PlanCard } from './PlanCard';
import { UpgradeButton } from './UpgradeButton';
import type { BillingCycle } from '../types';

interface ProPlanCardProps {
  cycle: BillingCycle;
  isCurrent?: boolean;
  variant: 'pricing' | 'billing';
}

const PRO_FEATURES = [
  'Unlimited connected mailboxes',
  '5,000 AI-parsed emails / month',
  '1-year data retention',
  'CSV + XLSX export',
  'Up to 3 user seats',
  'Priority email support',
] as const;

const PRICE_MONTHLY = '€15';
const PRICE_YEARLY = '€150';

export function ProPlanCard({
  cycle,
  isCurrent = false,
  variant,
}: ProPlanCardProps) {
  const price = cycle === 'monthly' ? PRICE_MONTHLY : PRICE_YEARLY;
  const priceSubLabel =
    cycle === 'monthly' ? 'per month · billed monthly' : 'per year · billed annually';

  const cta = (() => {
    if (variant === 'pricing') {
      return (
        <Button asChild className="w-full">
          <a href={`/sign-up?plan=pro&cycle=${cycle}`}>Upgrade to Pro</a>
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
      <UpgradeButton
        input={{ plan: 'pro', cycle, seats: 1 }}
        variant="default"
      >
        Upgrade to Pro
      </UpgradeButton>
    );
  })();

  return (
    <PlanCard
      icon={<Zap aria-hidden />}
      name="Pro"
      description="For growing teams that need higher volume, XLSX, and priority support."
      price={price}
      priceSubLabel={priceSubLabel}
      features={PRO_FEATURES}
      cta={cta}
      isCurrent={isCurrent}
      isFeatured={!isCurrent}
    />
  );
}
