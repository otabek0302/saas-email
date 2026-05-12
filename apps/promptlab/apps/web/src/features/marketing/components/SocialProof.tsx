import * as React from 'react';
import {
  Building2,
  Cog,
  Factory,
  Layers3,
  PackageOpen,
  Ship,
  Truck,
  Wrench,
} from 'lucide-react';

const LOGOS = [
  { Icon: Building2, label: 'ACME Procurement' },
  { Icon: Cog, label: 'Gridworks' },
  { Icon: Factory, label: 'Northbridge' },
  { Icon: Ship, label: 'Palfinder' },
  { Icon: Wrench, label: 'Cogworth' },
  { Icon: PackageOpen, label: 'Skylark Trade' },
  { Icon: Truck, label: 'Meridian Freight' },
  { Icon: Layers3, label: 'Aldra Systems' },
];

// Doubled so the marquee wraps seamlessly when translated -50%.
const TRACK = [...LOGOS, ...LOGOS];

export function SocialProof() {
  return (
    <section className="border-b bg-muted/30">
      <div className="container mx-auto max-w-6xl px-4 py-10">
        <p className="mb-6 text-center text-xs uppercase tracking-widest text-muted-foreground">
          Trusted by procurement teams
        </p>
        <div
          className="group relative overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_15%,black_85%,transparent)]"
          aria-label="Customer logos"
        >
          <div className="flex w-max animate-marquee gap-12 group-hover:[animation-play-state:paused]">
            {TRACK.map(({ Icon, label }, i) => (
              <div
                key={`${label}-${i}`}
                className="flex shrink-0 items-center gap-2 text-muted-foreground"
              >
                <Icon className="h-4 w-4" />
                <span className="text-sm font-semibold tracking-wide">{label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
