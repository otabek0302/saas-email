'use client';

/**
 * Public pricing client component (TASK-034).
 *
 * Holds the Monthly/Yearly toggle state. Lives in the (public) route group
 * so the page metadata stays in a server component above.
 */
import * as React from 'react';
import Link from 'next/link';

import {
  CustomPlanCard,
  EnterprisePlanCard,
  FreePlanCard,
  MonthlyYearlyToggle,
  ProPlanCard,
} from '@/features/billing/components';
import type { BillingCycle } from '@/features/billing/types';

export function PricingClient() {
  const [cycle, setCycle] = React.useState<BillingCycle>('monthly');

  return (
    <main className="container mx-auto flex flex-col gap-10 px-4 py-16">
      <header className="flex flex-col items-center gap-4 text-center">
        <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
          /pricing
        </p>
        <h1 className="text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
          Pricing that scales with your inbox
        </h1>
        <p className="max-w-2xl text-base text-muted-foreground">
          From a single mailbox to enterprise SSO with audit log — pick the
          plan that fits your team. Switch or cancel any time.
        </p>
        <MonthlyYearlyToggle value={cycle} onChange={setCycle} />
      </header>

      <section
        className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4"
        aria-label="Plan tiers"
      >
        <FreePlanCard variant="pricing" />
        <ProPlanCard cycle={cycle} variant="pricing" />
        <EnterprisePlanCard cycle={cycle} variant="pricing" />
        <CustomPlanCard />
      </section>

      <section className="mx-auto flex max-w-3xl flex-col gap-3 rounded-xl border bg-card p-6 text-sm text-muted-foreground">
        <h2 className="text-base font-semibold text-foreground">
          Frequently asked
        </h2>
        <details className="group">
          <summary className="cursor-pointer text-foreground">
            Can I start free?
          </summary>
          <p className="mt-1 text-muted-foreground">
            Yes — every account begins with the Free plan plus a 14-day Pro
            trial that auto-extends 7 days the first time you connect a
            mailbox. No card required.
          </p>
        </details>
        <details className="group">
          <summary className="cursor-pointer text-foreground">
            What currencies do you charge in?
          </summary>
          <p className="mt-1 text-muted-foreground">
            All plans are billed in EUR (€). VAT is added at checkout based
            on your billing country.
          </p>
        </details>
        <details className="group">
          <summary className="cursor-pointer text-foreground">
            What counts as an &quot;AI-parsed email&quot;?
          </summary>
          <p className="mt-1 text-muted-foreground">
            Each incoming email that we run through the LLM to extract
            procurement fields. Spam, marketing, and auto-classified
            non-procurement emails do not count.
          </p>
        </details>
      </section>

      <footer className="flex flex-col items-center gap-2 text-center text-sm text-muted-foreground">
        <p>
          Already have an account?{' '}
          <Link className="font-medium text-primary hover:underline" href="/sign-in">
            Sign in
          </Link>
        </p>
        <p>
          Need a tailored plan?{' '}
          <a
            className="font-medium text-primary hover:underline"
            href="mailto:sales@trypromptlab.com"
          >
            sales@trypromptlab.com
          </a>
        </p>
      </footer>
    </main>
  );
}
