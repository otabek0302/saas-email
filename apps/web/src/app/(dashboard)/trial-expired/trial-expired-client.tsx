'use client';

/**
 * Client-side renderer for /trial-expired (Spec step 8).
 *
 * Layout: a destructive-tone hero strip + a 4-card pricing grid mirroring
 * /pricing. Each card resolves its CTA against the existing
 * createCheckoutSession helper — no new mutation surface introduced here.
 *
 * Trial-state context comes from useDashboardSummary() purely to surface
 * how long the trial ran before expiring (audit-friendly copy). It does
 * NOT gate visibility — the middleware already enforces that an active
 * trial cannot reach this route.
 */
import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { format } from 'date-fns';
import { AlertOctagon, Building2, Crown, Loader2, Sparkles, Zap } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { PlanCard } from '@/features/billing/components/PlanCard';
import { createCheckoutSession } from '@/features/billing/api/client';
import { useDashboardSummary } from '@/features/dashboard/hooks/use-dashboard-summary';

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

const FREE_FEATURES = [
  '1 connected mailbox',
  '100 AI-parsed emails / month',
  '14-day data retention',
  'CSV export only',
  '1 user seat',
  'Community support',
] as const;

const CUSTOM_FEATURES = [
  'Dedicated infrastructure',
  'Custom parsing rules and models',
  'HIPAA BAA',
  'On-premise deployment option',
  'SCIM provisioning',
  'Custom SLA',
] as const;

const SALES_EMAIL = 'sales@trypromptlab.com';
const SALES_MAILTO = `mailto:${SALES_EMAIL}?subject=PromptLab%20Custom%20plan%20inquiry`;

interface UpgradeCtaProps {
  plan: 'pro' | 'enterprise';
  label: string;
}

/**
 * Pro / Enterprise CTA — tries real Stripe checkout, falls back to
 * /pricing?plan=<id> on 404 so the page still functions before the
 * billing API is fully wired.
 */
function UpgradeCta({ plan, label }: UpgradeCtaProps) {
  const router = useRouter();
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleClick() {
    setError(null);
    setPending(true);
    try {
      const session = await createCheckoutSession({
        plan,
        cycle: 'monthly',
        seats: 1,
      });
      if (session.url) {
        window.location.href = session.url;
        return;
      }
      router.push(`/pricing?plan=${plan}`);
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Checkout failed';
      if (/\b404\b/.test(message)) {
        router.push(`/pricing?plan=${plan}`);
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

function ExpiredHero({ trialEndedAt }: { trialEndedAt: string | null }) {
  const endedLabel = (() => {
    if (!trialEndedAt) return null;
    const parsed = new Date(trialEndedAt);
    if (Number.isNaN(parsed.getTime())) return null;
    return format(parsed, 'PPP');
  })();

  return (
    <header className="flex flex-col items-center gap-4 text-center">
      <div
        className="inline-flex items-center gap-2 rounded-full border border-destructive/40 bg-destructive/10 px-3 py-1 text-xs font-medium text-destructive"
        role="status"
      >
        <AlertOctagon className="h-3.5 w-3.5" aria-hidden />
        Trial ended
      </div>
      <h1 className="text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
        Your trial has ended
      </h1>
      <p className="max-w-2xl text-base text-muted-foreground">
        Your data is safe — pick a plan to keep parsing.
      </p>
      {endedLabel ? (
        <p className="text-xs text-muted-foreground">
          Trial period ended on {endedLabel}.
        </p>
      ) : null}
    </header>
  );
}

export function TrialExpiredClient() {
  const summary = useDashboardSummary();
  const trialEndedAt = summary.data?.trial?.trial_ends_at ?? null;

  return (
    <main className="container mx-auto flex flex-col gap-10 px-4 py-12">
      <ExpiredHero trialEndedAt={trialEndedAt} />

      <section
        className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4"
        aria-label="Plan tiers"
      >
        <PlanCard
          icon={<Zap aria-hidden />}
          name="Pro"
          description="For growing teams that need higher volume, XLSX, and priority support."
          price="€15"
          priceSubLabel="per month · billed monthly"
          features={PRO_FEATURES}
          cta={<UpgradeCta plan="pro" label="Upgrade to Pro" />}
          isFeatured
        />

        <PlanCard
          icon={<Building2 aria-hidden />}
          name="Enterprise"
          description="For organizations that need SSO, audit, and a 99.9% SLA."
          price="€99"
          priceSubLabel="per user · per month · billed monthly"
          features={ENTERPRISE_FEATURES}
          cta={<UpgradeCta plan="enterprise" label="Upgrade" />}
        />

        <PlanCard
          icon={<Crown aria-hidden />}
          name="Custom"
          description="Bespoke deployment for regulated or large-scale enterprises."
          price="Contact sales"
          priceSubLabel={`Email ${SALES_EMAIL}`}
          features={CUSTOM_FEATURES}
          cta={
            <Button asChild variant="outline" className="w-full">
              <a href={SALES_MAILTO}>Talk to sales</a>
            </Button>
          }
        />

        <PlanCard
          icon={<Sparkles aria-hidden />}
          name="Free"
          description="Stay on PromptLab with limited volume — keep historical data viewable."
          price="€0"
          priceSubLabel="Forever — no card required"
          features={FREE_FEATURES}
          cta={
            <Button asChild variant="outline" className="w-full">
              <Link href="/billing">Stay on Free</Link>
            </Button>
          }
        />
      </section>

      <footer className="mx-auto flex max-w-2xl flex-col items-center gap-2 text-center text-sm text-muted-foreground">
        <p>
          Need help choosing?{' '}
          <a
            className="font-medium text-primary hover:underline"
            href={SALES_MAILTO}
          >
            sales@trypromptlab.com
          </a>
        </p>
        <p>
          Or{' '}
          <Link className="font-medium text-primary hover:underline" href="/profile/view">
            review your profile
          </Link>{' '}
          while you decide.
        </p>
      </footer>
    </main>
  );
}
