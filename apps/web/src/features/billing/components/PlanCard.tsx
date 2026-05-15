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
 // Linear-style: rounded-lg, single hairline border. Active plan keeps a
 // single thin accent ring (no fill). Featured plan = no decoration; rely
 // on a tiny inline label above the title.
 return (
 <article
 className={cn(
 'relative flex flex-col rounded-lg border bg-card p-5',
 isCurrent && 'ring-1 ring-primary',
 className,
 )}
 data-current={isCurrent || undefined}
 data-featured={isFeatured || undefined}
 >
 {isCurrent ? (
 <span className="absolute -top-2.5 left-5 rounded-md border bg-card px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-primary">
 Current plan
 </span>
 ) : isFeatured ? (
 <span className="absolute -top-2.5 left-5 rounded-md border bg-card px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
 Most popular
 </span>
 ) : null}

 <header className="flex items-center gap-2.5">
 <span
 aria-hidden
 className="flex h-8 w-8 items-center justify-center rounded-md border text-muted-foreground [&_svg]:size-4"
 >
 {icon}
 </span>
 <h2 className="text-base font-semibold text-foreground">{name}</h2>
 </header>

 <p className="mt-2 min-h-[2.5rem] text-sm text-muted-foreground">
 {description}
 </p>

 <div className="mt-4">
 <div className="text-2xl font-semibold tracking-tight text-foreground">
 {price}
 </div>
 {priceSubLabel ? (
 <div className="mt-1 text-xs text-muted-foreground">{priceSubLabel}</div>
 ) : null}
 </div>

 <div className="mt-4">{cta}</div>

 <ul className="mt-5 flex flex-col gap-2 text-sm">
 {features.map((feature) => (
 <li key={feature} className="flex items-start gap-2 text-foreground">
 <Check
 aria-hidden
 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground"
 />
 <span>{feature}</span>
 </li>
 ))}
 </ul>
 </article>
 );
}
