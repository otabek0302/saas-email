'use client';

/**
 * Shared visual shell for every public auth page.
 *
 * Two-column on desktop:
 *  - Left: brand panel (indigo gradient + tagline + feature bullets)
 *  - Right: form card
 * Stacks to form-only on mobile.
 */

import * as React from 'react';
import Link from 'next/link';
import { CheckCircle2 } from 'lucide-react';
import { cn } from '@/shared/lib/utils';

interface AuthShellProps {
  title: string;
  subtitle?: string;
  /** Footer node rendered under the card — typically "Already have an account?". */
  footer?: React.ReactNode;
  children: React.ReactNode;
}

const BRAND_BULLETS: ReadonlyArray<string> = [
  'AI-powered supplier email parser',
  'Connect Gmail, Microsoft 365, IMAP',
  '14 procurement fields extracted automatically',
  '3-day free trial · no credit card',
];

export function AuthShell({ title, subtitle, footer, children }: AuthShellProps) {
  return (
    <main className="grid min-h-screen w-full bg-background lg:grid-cols-2">
      {/* Left brand panel — hidden on mobile to keep form-first focus. */}
      <aside
        aria-hidden
        className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-primary via-primary to-accent p-10 text-primary-foreground lg:flex"
      >
        {/* Subtle pattern overlay so the gradient doesn't look flat. */}
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.08]"
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% 20%, white 1px, transparent 1.5px), radial-gradient(circle at 80% 60%, white 1px, transparent 1.5px)',
            backgroundSize: '48px 48px, 64px 64px',
          }}
        />

        <Link
          href="/"
          className="relative z-10 inline-flex items-center gap-2 self-start text-base font-semibold tracking-tight hover:opacity-90"
        >
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-white/15 text-sm font-bold backdrop-blur-sm">
            P
          </span>
          PromptLab
        </Link>

        <div className="relative z-10 flex flex-col gap-6">
          <h2 className="text-2xl font-semibold leading-tight tracking-tight">
            Parse procurement emails automatically.
          </h2>
          <ul className="flex flex-col gap-3 text-sm text-primary-foreground/90">
            {BRAND_BULLETS.map((b) => (
              <li key={b} className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary-foreground" aria-hidden />
                <span>{b}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative z-10 text-xs text-primary-foreground/70">© PromptLab · Procurement intelligence</p>
      </aside>

      {/* Right form column. */}
      <section className="flex flex-col items-center justify-center px-6 py-10 sm:px-10 lg:px-12">
        <div className="flex w-full max-w-sm flex-col gap-6">
          {/* Mobile-only brand link (the left aside is hidden). */}
          <Link
            href="/"
            className={cn(
              'inline-flex items-center gap-2 self-start text-sm font-medium text-muted-foreground lg:hidden',
              'transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm',
            )}
          >
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-sm border bg-card text-[10px] font-semibold text-foreground">
              P
            </span>
            PromptLab
          </Link>

          <header className="flex flex-col gap-1">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">{title}</h1>
            {subtitle ? <p className="text-sm text-muted-foreground">{subtitle}</p> : null}
          </header>

          <div className="flex flex-col gap-3">{children}</div>

          {footer ? <div className="text-sm text-muted-foreground">{footer}</div> : null}
        </div>
      </section>
    </main>
  );
}
