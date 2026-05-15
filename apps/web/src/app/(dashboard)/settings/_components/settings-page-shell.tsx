'use client';

/**
 * Local settings shell for `/settings/*` pages.
 *
 * Renders a page heading + breadcrumb + content section using a left-aligned,
 * full-width layout instead of the centered narrow container used by the
 * shared `SettingsShell` in `features/auth`. The dashboard sidebar already
 * supplies horizontal framing; settings content fills the remaining width.
 */

import * as React from 'react';
import Link from 'next/link';
import { cn } from '@/shared/lib/utils';

export interface SettingsPageShellProps {
  readonly title: string;
  readonly description?: string;
  readonly breadcrumb?: ReadonlyArray<{ readonly href?: string; readonly label: string }>;
  readonly actions?: React.ReactNode;
  readonly children: React.ReactNode;
  /** Optional class hook for the outer wrapper. */
  readonly className?: string;
}

export function SettingsPageShell({
  title,
  description,
  breadcrumb,
  actions,
  children,
  className,
}: SettingsPageShellProps) {
  return (
    <div
      className={cn(
        'flex w-full max-w-6xl flex-col gap-6 px-6 py-6 lg:px-10',
        className,
      )}
    >
      {breadcrumb && breadcrumb.length > 0 ? (
        <nav aria-label="Breadcrumb">
          <ol className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            {breadcrumb.map((b, i) => (
              <li key={`${b.label}-${i}`} className="flex items-center gap-1.5">
                {b.href ? (
                  <Link
                    href={b.href}
                    className="rounded-sm underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {b.label}
                  </Link>
                ) : (
                  <span aria-current="page" className="text-foreground">
                    {b.label}
                  </span>
                )}
                {i < breadcrumb.length - 1 ? <span aria-hidden>/</span> : null}
              </li>
            ))}
          </ol>
        </nav>
      ) : null}

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {title}
          </h1>
          {description ? (
            <p className="mt-1 text-sm text-muted-foreground">{description}</p>
          ) : null}
        </div>
        {actions}
      </header>

      <section className="rounded-lg border border-border bg-card p-6">
        {children}
      </section>
    </div>
  );
}
