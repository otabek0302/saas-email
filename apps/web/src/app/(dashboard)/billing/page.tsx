'use client';

/**
 * Workspace billing page (TASK-033).
 *
 * Claude.ai-style 4-card pricing layout with a Monthly/Yearly toggle,
 * trial-context banner, and the currently-active plan visually pinned.
 *
 * Hard contract (worker spec §2):
 *  - Title at top, segmented toggle, 4 cards side-by-side @ desktop.
 *  - Mobile <640px stacked, tablet 640–1023px 2×2, desktop ≥1024px 4-up.
 *  - Each card is a SEPARATE component file (no map over a plans array).
 *  - Current plan card has the "Current plan" label and disabled button.
 */
import * as React from 'react';
import { Loader2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  CustomPlanCard,
  EnterprisePlanCard,
  FreePlanCard,
  MonthlyYearlyToggle,
  ProPlanCard,
  TrialBannerContext,
} from '@/features/billing/components';
import { useBillingPortal, usePlan } from '@/features/billing/hooks/use-plan';
import type { BillingCycle, Plan } from '@/features/billing/types';

function isCurrent(plan: Plan, tier: 'free' | 'pro' | 'enterprise' | 'custom'): boolean {
  if (plan === tier) return true;
  // Trialing workspaces are pre-Pro — show no "current plan" marker on Free.
  return false;
}

export default function BillingPage() {
  const [cycle, setCycle] = React.useState<BillingCycle>('monthly');
  const { data: plan, isLoading, isError, error, refetch } = usePlan();
  const portal = useBillingPortal();

  if (isLoading) {
    return (
      <main className="container mx-auto flex min-h-[60vh] items-center justify-center px-4 py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-label="Loading" />
      </main>
    );
  }

  if (isError || !plan) {
    return (
      <main className="container mx-auto flex min-h-[60vh] flex-col items-center justify-center gap-4 px-4 py-12 text-center">
        <h1 className="text-2xl font-semibold text-foreground">
          We couldn&apos;t load your plan
        </h1>
        <p className="max-w-md text-sm text-muted-foreground">
          {(error as Error | undefined)?.message ?? 'Please try again in a moment.'}
        </p>
        <Button type="button" variant="outline" onClick={() => refetch()}>
          Retry
        </Button>
      </main>
    );
  }

  const showManageBilling = plan.plan !== 'free' && plan.plan !== 'custom';

  return (
    <main className="container mx-auto flex flex-col gap-8 px-4 py-10">
      <header className="flex flex-col gap-3">
        <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
          /billing
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          Plans &amp; billing
        </h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Pick the plan that matches your team&apos;s parsing volume. Switch any
          time — pro-rated automatically. Yearly billing saves you two months.
        </p>
      </header>

      <TrialBannerContext plan={plan} />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <MonthlyYearlyToggle value={cycle} onChange={setCycle} />
        {showManageBilling ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => portal.mutate()}
            disabled={portal.isPending}
          >
            {portal.isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Opening portal…
              </>
            ) : (
              'Manage billing & invoices'
            )}
          </Button>
        ) : null}
      </div>

      {/* 4-card grid:
          mobile  (<640px): single column stack
          tablet  (640–1023px): 2×2 grid
          desktop (≥1024px): 4 in a row */}
      <section
        className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4"
        aria-label="Available plans"
      >
        <FreePlanCard
          variant="billing"
          isCurrent={isCurrent(plan.plan, 'free')}
        />
        <ProPlanCard
          cycle={cycle}
          variant="billing"
          isCurrent={isCurrent(plan.plan, 'pro')}
        />
        <EnterprisePlanCard
          cycle={cycle}
          variant="billing"
          isCurrent={isCurrent(plan.plan, 'enterprise')}
          defaultSeats={plan.member_count}
        />
        <CustomPlanCard isCurrent={isCurrent(plan.plan, 'custom')} />
      </section>

      <footer className="border-t pt-6 text-xs text-muted-foreground">
        <p>
          All prices in EUR (€). VAT added at checkout where applicable. Payment
          processing handled by Stripe — we never store card data.
        </p>
      </footer>
    </main>
  );
}
