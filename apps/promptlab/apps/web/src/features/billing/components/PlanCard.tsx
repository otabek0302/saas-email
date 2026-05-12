'use client';

/**
 * Shared PlanCard chrome (TASK-033 / TASK-034).
 *
 * Provides the visual envelope (border, padding, icon header, price slot,
 * CTA slot, feature list slot) used by the four concrete plan cards.
 *
 * IMPORTANT — HARD CONTRACT: this is NOT used with `.map()` over a static
 * plans array. Each of {Free, Pro, Enterprise, Custom} has its own dedicated
 * component file with its OWN feature list and OWN copy. This component is
 * just shared visual chrome — like a `<Card>` primitive.
 */
import * as React from 'react';
import { Check } from 'lucide-react';

import { cn } from '@/shared/lib/utils';

export interface PlanCardProps {
 icon: React.ReactNode;
 name: string;
 description: string;
 /**
 * The eye-catching headline price. Pre-formatted so each plan owns its
 * own price expression (€0, €15/mo, €99/seat/mo, "Contact sales").
 */
 price: React.ReactNode;
 /** Sub-line beneath the price (billing cadence, "per seat", etc). */
 priceSubLabel?: React.ReactNode;
 /**
 * Plain string feature list — each item is rendered with a Check glyph.
 * Self-contained per plan (no t() lookups split across files).
 */
 features: ReadonlyArray<string>;
 /** Button or upgrade CTA. Caller owns the click behavior. */
 cta: React.ReactNode;
 /**
 * When true, the card is the workspace's active plan. Renders a
 * "Current plan" label and a primary border. Only set on /billing.
 */
 isCurrent?: boolean;
 /** Highlight the recommended plan (Pro) with subtle border accent. */
 isFeatured?: boolean;
 className?: string;
}

export function PlanCard({
 icon,
 name,
 description,
 price,
 priceSubLabel,
 features,
 cta,
 isCurrent = false,
 isFeatured = false,
 className,
}: PlanCardProps) {
 return (
 <article
 className={cn(
 'relative flex flex-col rounded-xl border bg-card p-6',
 isFeatured && !isCurrent && 'border-primary/50',
 isCurrent && 'border-primary ring-1 ring-primary',
 className,
 )}
 data-current={isCurrent || undefined}
 data-featured={isFeatured || undefined}
 >
 {isCurrent ? (
 <span className="absolute -top-3 left-6 rounded-full bg-primary px-3 py-1 text-xs font-medium text-primary-foreground">
 Current plan
 </span>
 ) : isFeatured ? (
 <span className="absolute -top-3 left-6 rounded-full bg-accent px-3 py-1 text-xs font-medium text-accent-foreground">
 Most popular
 </span>
 ) : null}

 <header className="flex items-center gap-3">
 <span
 aria-hidden
 className="flex h-10 w-10 items-center justify-center rounded-lg bg-muted text-primary [&_svg]:size-5"
 >
 {icon}
 </span>
 <h2 className="text-lg font-semibold text-foreground">{name}</h2>
 </header>

 <p className="mt-3 min-h-[2.5rem] text-sm text-muted-foreground">
 {description}
 </p>

 <div className="mt-6">
 <div className="text-3xl font-bold tracking-tight text-foreground">
 {price}
 </div>
 {priceSubLabel ? (
 <div className="mt-1 text-xs text-muted-foreground">{priceSubLabel}</div>
 ) : null}
 </div>

 <div className="mt-6">{cta}</div>

 <ul className="mt-6 flex flex-col gap-2.5 text-sm">
 {features.map((feature) => (
 <li key={feature} className="flex items-start gap-2 text-foreground">
 <Check
 aria-hidden
 className="mt-0.5 h-4 w-4 shrink-0 text-success"
 />
 <span>{feature}</span>
 </li>
 ))}
 </ul>
 </article>
 );
}
