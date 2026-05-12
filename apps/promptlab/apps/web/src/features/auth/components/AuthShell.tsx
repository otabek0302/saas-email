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
  return (
    <main className="grid min-h-screen grid-cols-1 lg:grid-cols-2">
      <aside
        aria-hidden
        className={cn(
          'relative hidden lg:flex flex-col justify-between overflow-hidden',
          'bg-gradient-to-br from-primary via-primary to-[#4C1D95] p-12 text-primary-foreground',
        )}
      >
        <div className="flex items-center gap-2">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-md bg-white/15 font-mono text-lg font-bold">
            P
          </span>
          <span className="text-lg font-semibold tracking-tight">PromptLab</span>
        </div>
        <div className="flex flex-col gap-4 max-w-md">
          <p className="text-sm font-mono uppercase tracking-widest opacity-80">
            AI-parsed supplier emails
          </p>
          <h2 className="text-3xl font-bold leading-tight">
            Stop copy-pasting from supplier inboxes. Ship cleaner POs faster.
          </h2>
          <p className="text-base opacity-85 leading-relaxed">
            Connect Gmail, Microsoft 365, or IMAP. AI extracts price, qty, terms,
            and Incoterms with confidence scores. You confirm and export.
          </p>
        </div>
        <p className="text-xs opacity-60">
          © {new Date().getFullYear()} PromptLab · trypromptlab.com
        </p>
      </aside>

      <section className="flex flex-col items-center justify-center px-6 py-12 lg:px-12">
        <div className="flex w-full max-w-md flex-col gap-6">
          <Link
            href="/"
            className="lg:hidden text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
          >
            ← PromptLab
          </Link>
          <header className="flex flex-col gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {title}
            </h1>
            {subtitle ? (
              <p className="text-sm text-muted-foreground">{subtitle}</p>
            ) : null}
          </header>
          <div className="flex flex-col gap-4">{children}</div>
          {footer ? (
            <div className="text-sm text-muted-foreground">{footer}</div>
          ) : null}
        </div>
      </section>
    </main>
  );
}
