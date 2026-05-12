'use client';

/**
 * Monthly / Yearly segmented control (TASK-033 / TASK-034).
 *
 * Mirrors Claude.ai's pricing page: a 2-button pill where Yearly shows a
 * "2 months free" badge. Controlled — owner state is whichever page hosts
 * the pricing grid.
 */
import * as React from 'react';

import { cn } from '@/shared/lib/utils';
import type { BillingCycle } from '../types';

interface MonthlyYearlyToggleProps {
 value: BillingCycle;
 onChange: (next: BillingCycle) => void;
 className?: string;
}

export function MonthlyYearlyToggle({
 value,
 onChange,
 className,
}: MonthlyYearlyToggleProps) {
 return (
 <div
 role="radiogroup"
 aria-label="Billing cycle"
 className={cn(
 'inline-flex items-center rounded-full border bg-card p-1',
 className,
 )}
 >
 <button
 type="button"
 role="radio"
 aria-checked={value === 'monthly'}
 onClick={() => onChange('monthly')}
 className={cn(
 'rounded-full px-4 py-1.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring',
 value === 'monthly'
 ? 'bg-primary text-primary-foreground'
 : 'text-muted-foreground hover:text-foreground',
 )}
 >
 Monthly
 </button>
 <button
 type="button"
 role="radio"
 aria-checked={value === 'yearly'}
 onClick={() => onChange('yearly')}
 className={cn(
 'flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring',
 value === 'yearly'
 ? 'bg-primary text-primary-foreground'
 : 'text-muted-foreground hover:text-foreground',
 )}
 >
 Yearly
 <span
 className={cn(
 'rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
 value === 'yearly'
 ? 'bg-primary-foreground text-primary'
 : 'bg-success/15 text-success',
 )}
 >
 2 months free
 </span>
 </button>
 </div>
 );
}
