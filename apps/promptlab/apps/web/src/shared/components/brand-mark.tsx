'use client';

import * as React from 'react';
import Link from 'next/link';
import { cn } from '@/shared/lib/utils';

export interface BrandMarkProps {
  href?: string;
  className?: string;
  /** Hide the text "PromptLab" — used in collapsed sidebars. */
  iconOnly?: boolean;
}

/**
 * PromptLab wordmark. Wraps the logo block in a link by default.
 */
export function BrandMark({ href = '/', className, iconOnly = false }: BrandMarkProps) {
  return (
    <Link
      href={href}
      className={cn(
        'inline-flex items-center gap-2 font-semibold tracking-tight focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
        className,
      )}
      aria-label="PromptLab home"
    >
      <span
        aria-hidden
        className="grid h-7 w-7 place-items-center rounded-md bg-primary text-primary-foreground"
      >
        <span className="font-mono text-sm font-bold">P</span>
      </span>
      {!iconOnly && <span className="text-base">PromptLab</span>}
    </Link>
  );
}
