'use client';

/**
 * Plan picker client component (post-signup onboarding).
 *
 * Side-effects:
 *   - On mount, if the user already has a signed-in returning session
 *     (an access token in localStorage AND a `promptlab_onboarded` flag),
 *     we bounce to /dashboard so they don't re-enter onboarding.
 *   - "Start free trial" sets `promptlab_onboarded=1` and navigates to
 *     /dashboard.
 *   - "Choose Starter / Pro" attempts POST /api/billing/checkout for the
 *     real Stripe redirect URL; if that fails (no workspace header yet,
 *     dev mode, etc.) we gracefully fall back to /pricing where the
 *     existing checkout buttons are already wired.
 */
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Check, Sparkles, Zap } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { createCheckoutSession } from '@/features/billing/api/client';
import type { CheckoutSessionInput } from '@/features/billing/types';

const ONBOARDED_FLAG = 'promptlab_onboarded';
const ACCESS_COOKIE = 'promptlab_access_token';
const TRIAL_DAYS = 3;

function hasAccessCookie(): boolean {
  if (typeof document === 'undefined') return false;
  return new RegExp(`(?:^|;\\s*)${ACCESS_COOKIE}=[^;]+`).test(document.cookie);
}

interface PlanOption {
  id: 'trial' | 'starter' | 'pro';
  title: string;
  badge?: string;
  price: string;
  priceSubLabel: string;
  description: string;
  features: ReadonlyArray<string>;
  cta: string;
  icon: React.ReactNode;
  highlighted?: boolean;
}

const TRIAL_PLAN: PlanOption = {
  id: 'trial',
  title: 'Free 3-day trial',
  badge: 'Current',
  price: '€0',
  priceSubLabel: `Expires in ${TRIAL_DAYS} days`,
  description: 'Full Pro features for 3 days — no card required.',
  features: [
    'All Pro features unlocked',
    '1 connected mailbox',
    'Unlimited AI-parsed emails during trial',
    'CSV + XLSX exports',
    'Auto-extends 7 days when you connect a mailbox',
  ],
  cta: 'Start free trial',
  icon: <Sparkles aria-hidden className="h-5 w-5" />,
};

const STARTER_PLAN: PlanOption = {
  id: 'starter',
  title: 'Starter',
  price: '€19',
  priceSubLabel: 'per month',
  description: 'For small teams ready to move beyond the trial limits.',
  features: [
    '3 connected mailboxes',
    '2,500 AI-parsed emails / month',
    '90-day retention',
    'CSV + XLSX exports',
    '3 user seats',
    'Email support',
  ],
  cta: 'Choose Starter',
  icon: <Zap aria-hidden className="h-5 w-5" />,
};

const PRO_PLAN: PlanOption = {
  id: 'pro',
  title: 'Pro',
  badge: 'Most popular',
  price: '€49',
  priceSubLabel: 'per month',
  description: 'For growing teams with high volume and audit needs.',
  features: [
    '10 connected mailboxes',
    '10,000 AI-parsed emails / month',
    '1-year retention',
    'CSV + XLSX + API exports',
    '10 user seats',
    'Priority support',
  ],
  cta: 'Choose Pro',
  icon: <Sparkles aria-hidden className="h-5 w-5" />,
  highlighted: true,
};

function PlanCard({
  plan,
  onSelect,
  isPending,
}: {
  plan: PlanOption;
  onSelect: (plan: PlanOption) => void;
  isPending: boolean;
}) {
  return (
    <article
      className={[
        'relative flex flex-col gap-4 rounded-xl border bg-card p-6 shadow-sm transition',
        plan.highlighted
          ? 'border-primary/60 ring-1 ring-primary/30'
          : 'border-border',
      ].join(' ')}
      aria-label={plan.title}
    >
      {plan.badge ? (
        <span
          className={[
            'absolute -top-3 right-4 rounded-full px-2 py-0.5 text-xs font-semibold',
            plan.id === 'trial'
              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
              : 'bg-primary text-primary-foreground',
          ].join(' ')}
        >
          {plan.badge}
        </span>
      ) : null}
      <header className="flex items-center gap-2 text-foreground">
        {plan.icon}
        <h2 className="text-lg font-semibold">{plan.title}</h2>
      </header>
      <div className="flex items-baseline gap-2">
        <span className="text-3xl font-bold text-foreground">{plan.price}</span>
        <span className="text-sm text-muted-foreground">{plan.priceSubLabel}</span>
      </div>
      <p className="text-sm text-muted-foreground">{plan.description}</p>
      <ul className="flex flex-col gap-2 text-sm" aria-label={`${plan.title} features`}>
        {plan.features.map((feature) => (
          <li key={feature} className="flex items-start gap-2 text-foreground/90">
            <Check
              aria-hidden
              className="mt-0.5 h-4 w-4 flex-none text-primary"
            />
            <span>{feature}</span>
          </li>
        ))}
      </ul>
      <Button
        type="button"
        size="lg"
        variant={plan.highlighted ? 'default' : 'outline'}
        className="mt-auto w-full"
        onClick={() => onSelect(plan)}
        disabled={isPending}
      >
        <span>{plan.cta}</span>
        <ArrowRight aria-hidden className="ml-2 h-4 w-4" />
      </Button>
    </article>
  );
}

export function PlanPickerClient() {
  const router = useRouter();
  const [pendingId, setPendingId] = React.useState<PlanOption['id'] | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  // Bounce returning users straight to /dashboard if they've already onboarded.
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const onboarded = window.localStorage.getItem(ONBOARDED_FLAG);
      const token = window.localStorage.getItem('promptlab_access_token');
      if (onboarded === '1' && token) {
        router.replace('/dashboard');
      }
    } catch {
      // localStorage unavailable — render the picker.
    }
  }, [router]);

  function markOnboarded(): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(ONBOARDED_FLAG, '1');
    } catch {
      // Swallowed — onboarding flag is a UX nicety, not a correctness gate.
    }
  }

  async function handleSelect(plan: PlanOption): Promise<void> {
    setError(null);
    setPendingId(plan.id);
    try {
      if (plan.id === 'trial') {
        markOnboarded();
        router.push('/dashboard');
        return;
      }

      // E3 fix — unauthenticated visitors landing here directly should not
      // be silently 401'd into a confusing /sign-in bounce. Send them to
      // signup with the plan persisted instead.
      if (!hasAccessCookie()) {
        router.push(`/sign-up?plan=${plan.id}`);
        return;
      }

      // Paid tiers: try Stripe Checkout, fall back to /pricing.
      const input: CheckoutSessionInput = {
        plan: plan.id === 'pro' ? 'pro' : 'pro', // Starter not yet a backend tier; treat as pro/monthly
        cycle: 'monthly',
        seats: 1,
      };
      try {
        const session = await createCheckoutSession(input);
        markOnboarded();
        if (session.url) {
          window.location.href = session.url;
          return;
        }
      } catch {
        // Expected when there's no workspace context yet — keep going to /pricing.
      }
      markOnboarded();
      router.push(`/pricing?plan=${plan.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start checkout');
      setPendingId(null);
    }
  }

  return (
    <main className="container mx-auto flex flex-col gap-10 px-4 py-16">
      <header className="flex flex-col items-center gap-3 text-center">
        <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
          /onboarding/plan
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          You&apos;re in — pick how to start
        </h1>
        <p className="max-w-2xl text-base text-muted-foreground">
          Every new account gets a {TRIAL_DAYS}-day Pro trial automatically.
          Stay on the trial, or jump straight to a paid plan.
        </p>
      </header>

      <section
        className="mx-auto grid w-full max-w-5xl grid-cols-1 gap-6 md:grid-cols-3"
        aria-label="Plan choices"
      >
        <PlanCard plan={TRIAL_PLAN} onSelect={handleSelect} isPending={pendingId === 'trial'} />
        <PlanCard plan={STARTER_PLAN} onSelect={handleSelect} isPending={pendingId === 'starter'} />
        <PlanCard plan={PRO_PLAN} onSelect={handleSelect} isPending={pendingId === 'pro'} />
      </section>

      {error ? (
        <p
          role="alert"
          className="mx-auto max-w-2xl rounded-md border border-destructive/30 bg-destructive/5 px-4 py-2 text-center text-sm text-destructive"
        >
          {error}
        </p>
      ) : null}

      <p className="text-center text-sm text-muted-foreground">
        You can switch or cancel any time from Settings → Billing.
      </p>
    </main>
  );
}
