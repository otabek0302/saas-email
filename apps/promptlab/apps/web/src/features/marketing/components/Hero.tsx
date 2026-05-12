import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, Sparkles, Mail, FileCheck2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

interface HeroProps {
  tagline?: string;
  subhead?: string;
  primaryCtaHref?: string;
  primaryCtaLabel?: string;
  secondaryCtaHref?: string;
  secondaryCtaLabel?: string;
}

export function Hero({
  tagline = 'AI-parsed supplier emails, ready to ship.',
  subhead = 'Connect Gmail, Microsoft 365, or IMAP. PromptLab reads only — never sends. AI extracts POs, RFQs, invoices with per-field confidence you can audit.',
  primaryCtaHref = '/sign-up',
  primaryCtaLabel = 'Start free trial',
  secondaryCtaHref = '/pricing',
  secondaryCtaLabel = 'See pricing',
}: HeroProps) {
  return (
    <section className="relative flex min-h-[calc(100vh-3.5rem)] items-center overflow-hidden border-b">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(circle_at_50%_-10%,hsl(var(--primary)/0.15),transparent_60%)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-px bg-gradient-to-r from-transparent via-border to-transparent"
      />

      <div className="container mx-auto flex max-w-3xl flex-col items-center gap-6 px-4 py-16 text-center">
        <Badge
          variant="secondary"
          className="animate-fade-in-up gap-1.5 font-normal opacity-0 [animation-delay:50ms]"
        >
          <Sparkles className="h-3 w-3 text-primary" />
          Read-only · GDPR · SOC 2 in flight
        </Badge>

        <h1
          className="animate-fade-in-up text-balance text-4xl font-bold tracking-tight opacity-0 [animation-delay:150ms] sm:text-5xl lg:text-6xl"
        >
          {tagline}
        </h1>

        <p
          className="animate-fade-in-up text-balance text-base text-muted-foreground opacity-0 [animation-delay:250ms]"
        >
          {subhead}
        </p>

        <div
          className="animate-fade-in-up flex flex-col gap-2 opacity-0 [animation-delay:350ms] sm:flex-row"
        >
          <Button asChild size="lg">
            <Link href={primaryCtaHref}>
              {primaryCtaLabel}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
          <Button asChild variant="outline" size="lg">
            <Link href={secondaryCtaHref}>{secondaryCtaLabel}</Link>
          </Button>
        </div>

        <p className="animate-fade-in-up text-xs text-muted-foreground opacity-0 [animation-delay:450ms]">
          No credit card · 3-day trial · cancel any time
        </p>

        <div
          className="animate-fade-in-up mt-8 flex items-center gap-6 text-xs text-muted-foreground opacity-0 [animation-delay:550ms]"
        >
          <span className="flex items-center gap-1.5">
            <Mail className="h-3.5 w-3.5" /> Gmail / M365 / IMAP
          </span>
          <span className="h-3 w-px bg-border" />
          <span className="flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5" /> GPT-4o · Claude
          </span>
          <span className="h-3 w-px bg-border" />
          <span className="flex items-center gap-1.5">
            <FileCheck2 className="h-3.5 w-3.5" /> 14-col table
          </span>
        </div>
      </div>
    </section>
  );
}
