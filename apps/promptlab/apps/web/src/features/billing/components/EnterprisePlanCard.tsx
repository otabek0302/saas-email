'use client';

/**
 * Enterprise plan card (TASK-033 / TASK-034).
 *
 * Self-contained per worker spec §2 HARD CONTRACT.
 *
 * Plan specs (worker §2):
 *   €99/user/mo or €990/user/yr (per-seat) · 50k AI-parsed/seat ·
 *   custom retention to 7y · SSO/SAML · audit log export · SLA 99.9% ·
 *   dedicated onboarding · CTA "Upgrade" (with seat picker before checkout).
 */
import * as React from 'react';
import { Building2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

import { PlanCard } from './PlanCard';
import { SeatPicker } from './SeatPicker';
import { UpgradeButton } from './UpgradeButton';
import type { BillingCycle } from '../types';

interface EnterprisePlanCardProps {
  cycle: BillingCycle;
  isCurrent?: boolean;
  variant: 'pricing' | 'billing';
  /** Workspace member count — used as the seat-picker default. */
  defaultSeats?: number;
}

const ENTERPRISE_FEATURES = [
  '50,000 AI-parsed emails per seat / month',
  'Custom retention up to 7 years',
  'SSO / SAML 2.0',
  'Audit log export',
  '99.9% SLA',
  'Dedicated onboarding manager',
] as const;

const PRICE_MONTHLY = '€99';
const PRICE_YEARLY = '€990';

export function EnterprisePlanCard({
  cycle,
  isCurrent = false,
  variant,
  defaultSeats = 1,
}: EnterprisePlanCardProps) {
  const [open, setOpen] = React.useState(false);
  const [seats, setSeats] = React.useState(Math.max(1, defaultSeats));

  // Sync seats from prop whenever the dialog re-opens.
  React.useEffect(() => {
    if (open) {
      setSeats(Math.max(1, defaultSeats));
    }
  }, [open, defaultSeats]);

  const price = cycle === 'monthly' ? PRICE_MONTHLY : PRICE_YEARLY;
  const priceSubLabel =
    cycle === 'monthly'
      ? 'per user · per month · billed monthly'
      : 'per user · per year · billed annually';

  const cta = (() => {
    if (variant === 'pricing') {
      return (
        <Button asChild className="w-full">
          <a href={`/sign-up?plan=enterprise&cycle=${cycle}`}>Upgrade</a>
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
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button type="button" className="w-full">
            Upgrade
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Choose your seat count</DialogTitle>
            <DialogDescription>
              Enterprise is billed per seat. Default is your current workspace
              member count — you can pre-allocate seats for invitees here.
            </DialogDescription>
          </DialogHeader>

          <SeatPicker
            value={seats}
            onChange={setSeats}
            helperText={`${price} × ${seats} seat${seats === 1 ? '' : 's'} = ${formatTotal(price, seats)} ${cycle === 'monthly' ? 'per month' : 'per year'}`}
          />

          <DialogFooter>
            <UpgradeButton
              input={{ plan: 'enterprise', cycle, seats }}
              fullWidth={false}
            >
              Continue to checkout
            </UpgradeButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  })();

  return (
    <PlanCard
      icon={<Building2 aria-hidden />}
      name="Enterprise"
      description="For organizations that need SSO, audit, and a 99.9% SLA."
      price={price}
      priceSubLabel={priceSubLabel}
      features={ENTERPRISE_FEATURES}
      cta={cta}
      isCurrent={isCurrent}
    />
  );
}

function formatTotal(price: string, seats: number): string {
  // price is "€99" or "€990" — keep symbol, parse amount, format.
  const symbol = price.replace(/[\d.]/g, '');
  const amount = Number(price.replace(/[^\d.]/g, ''));
  if (Number.isNaN(amount)) return `${price} × ${seats}`;
  return `${symbol}${(amount * seats).toLocaleString('en-US')}`;
}
