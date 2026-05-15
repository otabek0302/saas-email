/**
 * Post-signup plan picker (Task B).
 *
 * Lives in the (public) route group so newly-signed-up users (who do not
 * yet have an active workspace context) can land here straight from the
 * signup form. Logged-in returning users are bounced straight to the
 * dashboard so they don't accidentally re-enter onboarding.
 *
 * Three cards:
 *   1. Free Trial   — current; expires in 3 days  → /dashboard
 *   2. Starter      → /pricing (real Stripe Checkout lives there)
 *   3. Pro          → /pricing
 *
 * We deliberately do NOT call `/api/billing/checkout` here yet — the user
 * arrives without an active `x-workspace-id` header (workspace middleware
 * pending in TASK-021), so Stripe Checkout would 4xx. Routing the paid
 * tiers to /pricing keeps the existing happy path intact.
 */
import type { Metadata } from 'next';

import { PlanPickerClient } from './plan-picker-client';

export const metadata: Metadata = {
  title: 'Pick your plan',
  description:
    'Choose how you want to start with PromptLab — free 3-day Pro trial, Starter, or Pro.',
  // Onboarding pages should not be indexed by search engines.
  robots: { index: false, follow: false },
};

export default function OnboardingPlanPage() {
  return <PlanPickerClient />;
}
