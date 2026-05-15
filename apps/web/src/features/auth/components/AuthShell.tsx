'use client';

/**
 * Shared visual shell for every public auth page.
 *
 * Two-column on desktop:
 *  - Left: brand panel (violet gradient + tagline)
 *  - Right: form card
 * Stacks on mobile (form-only above the fold).
 *
 * This component is local to the auth slice — the global `(public)` layout
 * is owned by builder-7-design. We render a self-contained card to remain
 * usable even if that layout is bare.
 */

import * as React from 'react';
import Link from 'next/link';
import { cn } from '@/shared/lib/utils';

interface AuthShellProps {
  title: string;
  subtitle?: string;
  /** Footer node rendered under the card — typically "Already have an account?". */
  footer?: React.ReactNode;
  children: React.ReactNode;
}

export function AuthShell({ title, subtitle, footer, children }: AuthShellProps) {
  // Linear-style: single-column centered card on a flat background. No
  // gradient side panel. Tight typography — h1 text-2xl, body text-sm.
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background px-6 py-12">
      <div className="flex w-full max-w-sm flex-col gap-6">
        <Link
          href="/"
          className={cn(
            'inline-flex items-center gap-2 self-start text-sm font-medium text-muted-foreground',
            'transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm',
          )}
        >
          <span className="inline-flex h-5 w-5 items-center justify-center rounded-sm border bg-card text-[10px] font-semibold text-foreground">
            P
          </span>
          PromptLab
        </Link>
        <header className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {title}
          </h1>
          {subtitle ? (
            <p className="text-sm text-muted-foreground">{subtitle}</p>
          ) : null}
        </header>
        <div className="flex flex-col gap-3">{children}</div>
        {footer ? (
          <div className="text-sm text-muted-foreground">{footer}</div>
        ) : null}
      </div>
    </main>
  );
}
