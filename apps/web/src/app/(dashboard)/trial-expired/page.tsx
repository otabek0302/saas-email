/**
 * /trial-expired — lockdown landing page (Spec step 8).
 *
 * Reached two ways:
 *   1. Middleware redirect: any /inbox · /data · /exports · /rules ·
 *      /integrations · /settings (except /settings/profile) request from
 *      a JWT with `plan_status === 'expired'` lands here.
 *   2. Explicit /trial-expired link from billing reminders.
 *
 * Visual: mirrors the public /pricing 4-card grid (Pro · Enterprise ·
 * Custom · Free) but with the trial-expired headline + a banner that
 * makes the lockdown state explicit. Pure presentational — checkout is
 * delegated to `createCheckoutSession` from `features/billing/api/client.ts`.
 */
import type { Metadata } from 'next';
import { TrialExpiredClient } from './trial-expired-client';

export const metadata: Metadata = {
  title: 'Your trial has ended · PromptLab',
  description:
    'Your trial has ended. Your data is safe — pick a plan to keep parsing.',
  robots: { index: false, follow: false },
};

export default function TrialExpiredPage() {
  return <TrialExpiredClient />;
}
