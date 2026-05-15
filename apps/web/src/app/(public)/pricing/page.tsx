/**
 * Public pricing page (TASK-034).
 *
 * Claude.ai-style 4-card layout — Free / Pro / Enterprise / Custom — with
 * Monthly/Yearly toggle. Each card is a SEPARATE component file per worker
 * spec §2 HARD CONTRACT (no map over a static plans array).
 *
 * Different from /billing:
 *  - Public route — no auth needed
 *  - CTAs route to /signup?plan=<tier>&cycle=<cycle> (no Stripe Checkout
 *    is possible without a workspace yet)
 *  - No "Current plan" labels — the visitor isn't logged in
 *  - No trial banner
 */
import type { Metadata } from 'next';
import { Suspense } from 'react';

import { PricingClient } from './pricing-client';

export const metadata: Metadata = {
  title: 'Pricing',
  description:
    'Simple, transparent pricing for PromptLab. Start free, scale to Pro, or talk to sales for Enterprise and Custom.',
  alternates: { canonical: '/pricing' },
};

// Next 14+ requires `useSearchParams()` consumers to sit under a Suspense
// boundary during static export, otherwise the page de-opts into a runtime
// CSR-bailout that breaks `next build`. The Suspense wrapper preserves the
// static shell and only the inner client component re-renders with query
// params on the client.
export default function PricingPage() {
  return (
    <Suspense fallback={null}>
      <PricingClient />
    </Suspense>
  );
}
