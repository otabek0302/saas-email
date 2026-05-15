'use client';

import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/shared/lib/utils';

// Linear-style badges: flatter — single ring color per variant, transparent
// fill. Default is the most-used "outline" style; legacy filled variants
// kept but desaturated for back-compat with existing call sites.
const badgeVariants = cva(
  'inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2',
  {
    variants: {
      variant: {
        default: 'border-border bg-transparent text-foreground',
        secondary: 'border-border bg-muted text-muted-foreground',
        destructive: 'border-destructive/30 bg-transparent text-destructive',
        success: 'border-success/30 bg-transparent text-success',
        warning: 'border-primary/30 bg-transparent text-primary',
        outline: 'border-border bg-transparent text-foreground',
      },
    },
    defaultVariants: { variant: 'default' },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
