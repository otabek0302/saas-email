'use client';

/**
 * Public pricing client component (TASK-034).
 *
 * Holds the Monthly/Yearly toggle state. Lives in the (public) route group
 * so the page metadata stays in a server component above.
 *
 * E3 fix — auth-aware CTAs:
 *   The shipped ProPlanCard / EnterprisePlanCard `variant="pricing"` always
 *   route to `/sign-up?plan=...`, which for an already-signed-in user is
 *   the wrong destination (and was the root of the "Choose Pro → /sign-in"
 *   bug since /sign-up's downstream redirects bounced authed users with
 *   half-credentials). This client overlays a smart CTA on the Pro and
 *   Enterprise cards:
 *     - Authenticated → POST /billing/checkout (Stripe URL on success;
 *       fall back to ?plan=<id> sticky param on failure)
 *     - Unauthenticated → /sign-up?plan=<id>
 *
 *   The Free + Custom cards keep their unconditional destinations because
 *   they do not require checkout.
 */
import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Loader2, Zap, Building2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  CustomPlanCard,
  FreePlanCard,
  MonthlyYearlyToggle,
} from '@/features/billing/components';
import { PlanCard } from '@/features/billing/components/PlanCard';
import { createCheckoutSession } from '@/features/billing/api/client';
import type { BillingCycle } from '@/features/billing/types';

const PRO_FEATURES = [
  'Unlimited connected mailboxes',
  '5,000 AI-parsed emails / month',
  '1-year data retention',
  'CSV + XLSX export',
  'Up to 3 user seats',
  'Priority email support',
] as const;

const ENTERPRISE_FEATURES = [
  '50,000 AI-parsed emails per seat / month',
  'Custom retention up to 7 years',
  'SSO / SAML 2.0',
  'Audit log export',
  '99.9% SLA',
  'Dedicated onboarding manager',
] as const;

const ACCESS_COOKIE = 'promptlab_access_token';

function hasAccessCookie(): boolean {
  if (typeof document === 'undefined') return false;
  return new RegExp(`(?:^|;\\s*)${ACCESS_COOKIE}=[^;]+`).test(document.cookie);
}

interface SmartCheckoutCtaProps {
  plan: 'pro' | 'enterprise';
  cycle: BillingCycle;
  label: string;
}

function SmartCheckoutCta({ plan, cycle, label }: SmartCheckoutCtaProps) {
  const router = useRouter();
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleClick() {
    setError(null);

    // Unauthenticated: persist chosen plan through signup.
    if (!hasAccessCookie()) {
      router.push(`/sign-up?plan=${plan}&cycle=${cycle}`);
      return;
    }

    // Authenticated: try real Stripe checkout. The billing API client attaches
    // the bearer token, so a 401 here genuinely means the session is stale.
    setPending(true);
    try {
      const session = await createCheckoutSession({ plan, cycle, seats: 1 });
      if (session.url) {
        window.location.href = session.url;
        return;
      }
      router.push(`/pricing?plan=${plan}&cycle=${cycle}`);
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Checkout failed';
      // 404 / endpoint-not-deployed → fall back to sticky plan param (the
      // same graceful fallback /onboarding/plan uses).
      if (/\b404\b/.test(message)) {
        router.push(`/pricing?plan=${plan}&cycle=${cycle}`);
        return;
      }
      setError(message);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <Button
        type="button"
        onClick={handleClick}
        disabled={pending}
        className="w-full"
      >
        {pending ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Redirecting…
          </>
        ) : (
          label
        )}
      </Button>
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function ProCard({ cycle }: { cycle: BillingCycle }) {
  const price = cycle === 'monthly' ? '€15' : '€150';
  const sub = cycle === 'monthly' ? 'per month · billed monthly' : 'per year · billed annually';
  return (
    <PlanCard
      icon={<Zap aria-hidden />}
      name="Pro"
      description="For growing teams that need higher volume, XLSX, and priority support."
      price={price}
      priceSubLabel={sub}
      features={PRO_FEATURES}
      cta={<SmartCheckoutCta plan="pro" cycle={cycle} label="Upgrade to Pro" />}
      isFeatured
    />
  );
}

function EnterpriseCard({ cycle }: { cycle: BillingCycle }) {
  const price = cycle === 'monthly' ? '€99' : '€990';
  const sub =
    cycle === 'monthly'
      ? 'per user · per month · billed monthly'
      : 'per user · per year · billed annually';
  return (
    <PlanCard
      icon={<Building2 aria-hidden />}
      name="Enterprise"
      description="For organizations that need SSO, audit, and a 99.9% SLA."
      price={price}
      priceSubLabel={sub}
      features={ENTERPRISE_FEATURES}
      cta={<SmartCheckoutCta plan="enterprise" cycle={cycle} label="Upgrade" />}
    />
  );
}

export function PricingClient() {
  const params = useSearchParams();
  const t = useTranslations('marketing');
  const tCommon = useTranslations('common');
  const initialCycle: BillingCycle =
    params.get('cycle') === 'yearly' ? 'yearly' : 'monthly';
  const [cycle, setCycle] = React.useState<BillingCycle>(initialCycle);

  return (
    <main className="container mx-auto flex flex-col gap-10 px-4 py-16">
      <header className="flex flex-col items-center gap-4 text-center">
        <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
          /pricing
        </p>
        <h1 className="text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
          {t('pricing_title')}
        </h1>
        <p className="max-w-2xl text-base text-muted-foreground">
          {t('pricing_subtitle')}
        </p>
        <MonthlyYearlyToggle value={cycle} onChange={setCycle} />
      </header>

      <section
        className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4"
        aria-label="Plan tiers"
      >
        <FreePlanCard variant="pricing" />
        <ProCard cycle={cycle} />
        <EnterpriseCard cycle={cycle} />
        <CustomPlanCard />
      </section>

      <section className="mx-auto flex max-w-3xl flex-col gap-3 rounded-xl border bg-card p-6 text-sm text-muted-foreground">
        <h2 className="text-base font-semibold text-foreground">
          {t('faq_title')}
        </h2>
        <details className="group">
          <summary className="cursor-pointer text-foreground">
            {t('faq_start_free_q')}
          </summary>
          <p className="mt-1 text-muted-foreground">
            {t('faq_start_free_a')}
          </p>
        </details>
        <details className="group">
          <summary className="cursor-pointer text-foreground">
            {t('faq_currency_q')}
          </summary>
          <p className="mt-1 text-muted-foreground">
            {t('faq_currency_a')}
          </p>
        </details>
        <details className="group">
          <summary className="cursor-pointer text-foreground">
            {t('faq_email_count_q')}
          </summary>
          <p className="mt-1 text-muted-foreground">
            {t('faq_email_count_a')}
          </p>
        </details>
      </section>

      <footer className="flex flex-col items-center gap-2 text-center text-sm text-muted-foreground">
        <p>
          {t('have_account')}{' '}
          <Link className="font-medium text-primary hover:underline" href="/sign-in">
            {tCommon('sign_in')}
          </Link>
        </p>
        <p>
          {t('need_custom_plan')}{' '}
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
