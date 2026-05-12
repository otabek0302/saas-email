'use client';

/**
 * Custom plan card (TASK-033 / TASK-034).
 *
 * Self-contained per worker spec §2 HARD CONTRACT.
 *
 * Plan specs (worker §2):
 *   Contact sales · dedicated infra · custom parsing · HIPAA BAA ·
 *   on-prem · SCIM · custom SLA · CTA "Talk to sales" →
 *   mailto:sales@trypromptlab.com
 */
import { Crown } from 'lucide-react';

import { Button } from '@/components/ui/button';

import { PlanCard } from './PlanCard';

interface CustomPlanCardProps {
  isCurrent?: boolean;
}

const CUSTOM_FEATURES = [
  'Dedicated infrastructure',
  'Custom parsing rules and models',
  'HIPAA BAA',
  'On-premise deployment option',
  'SCIM provisioning',
  'Custom SLA',
] as const;

const SALES_EMAIL = 'sales@trypromptlab.com';
const MAILTO = `mailto:${SALES_EMAIL}?subject=PromptLab%20Custom%20plan%20inquiry`;

export function CustomPlanCard({ isCurrent = false }: CustomPlanCardProps) {
  const cta = isCurrent ? (
    <Button type="button" variant="outline" className="w-full" disabled>
      Current plan
    </Button>
  ) : (
    <Button asChild variant="outline" className="w-full">
      <a href={MAILTO}>Talk to sales</a>
    </Button>
  );

  return (
    <PlanCard
      icon={<Crown aria-hidden />}
      name="Custom"
      description="Bespoke deployment for regulated or large-scale enterprises."
      price="Contact sales"
      priceSubLabel={`Email ${SALES_EMAIL}`}
      features={CUSTOM_FEATURES}
      cta={cta}
      isCurrent={isCurrent}
    />
  );
}
