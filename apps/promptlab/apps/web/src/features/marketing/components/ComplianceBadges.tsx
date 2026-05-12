import * as React from 'react';
import { Badge } from '@/components/ui/badge';

const BADGES = [
  { label: 'GDPR aligned', status: 'live' as const },
  { label: 'SOC 2 Type II', status: 'in-flight' as const },
  { label: 'ISO 27001', status: 'planned' as const },
  { label: 'EU data residency', status: 'live' as const },
];

const STATUS_VARIANT = {
  live: 'default',
  'in-flight': 'secondary',
  planned: 'outline',
} as const;

export function ComplianceBadges() {
  return (
    <section className="container mx-auto max-w-5xl px-4 py-8">
      <ul className="flex flex-wrap items-center justify-center gap-2">
        {BADGES.map((b) => (
          <li key={b.label} className="flex items-center gap-1.5 rounded-md border bg-card px-3 py-1.5">
            <span className="text-xs font-medium">{b.label}</span>
            <Badge variant={STATUS_VARIANT[b.status]} className="h-4 px-1.5 text-[10px] font-normal">
              {b.status}
            </Badge>
          </li>
        ))}
      </ul>
    </section>
  );
}
