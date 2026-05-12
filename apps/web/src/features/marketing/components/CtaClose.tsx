import * as React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface CtaCloseProps {
  heading?: string;
  body?: string;
  primaryHref?: string;
  primaryLabel?: string;
  secondaryHref?: string;
  secondaryLabel?: string;
}

export function CtaClose({
  heading = 'Connect a mailbox in 90 seconds.',
  body = 'Read-only access · 3-day Pro trial · cancel any time. No credit card, no auto-charge.',
  primaryHref = '/sign-up',
  primaryLabel = 'Start free trial',
  secondaryHref = '/pricing',
  secondaryLabel = 'See pricing',
}: CtaCloseProps) {
  return (
    <section className="relative border-b">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(circle_at_50%_120%,hsl(var(--primary)/0.12),transparent_60%)]"
      />
      <div className="container mx-auto flex max-w-3xl flex-col items-center gap-5 px-4 py-20 text-center sm:py-24">
        <h2 className="text-balance text-3xl font-bold tracking-tight sm:text-4xl">
          {heading}
        </h2>
        <p className="text-balance text-sm text-muted-foreground sm:text-base">
          {body}
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button asChild size="lg">
            <Link href={primaryHref}>
              {primaryLabel}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
          <Button asChild variant="ghost" size="lg">
            <Link href={secondaryHref}>{secondaryLabel}</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
