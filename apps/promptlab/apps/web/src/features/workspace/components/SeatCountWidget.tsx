'use client';

/**
 * Seat-count progress widget for Members + Invite pages (TASK-023 / TASK-024).
 *
 * Visualizes `used / limit` with a progress bar. Warns when ≥ 90% used so
 * admins notice before invites start failing. Pluralization is inline —
 * keep the component self-contained.
 */

import * as React from 'react';
import Link from 'next/link';
import { cn } from '@/shared/lib/utils';

interface Props {
  used: number;
  limit: number;
  plan: 'trial' | 'free' | 'pro' | 'enterprise' | 'custom';
}

export function SeatCountWidget({ used, limit, plan }: Props) {
  const ratio = Math.max(0, Math.min(1, used / Math.max(1, limit)));
  const pct = Math.round(ratio * 100);
  const isFull = used >= limit;
  const nearFull = ratio >= 0.9 && !isFull;
  const barColor = isFull
    ? 'bg-destructive'
    : nearFull
      ? 'bg-warning'
      : 'bg-primary';
  return (
    <div
      role="region"
      aria-label="Seat usage"
      className={cn(
        'flex flex-col gap-2 rounded-md border p-3',
        isFull
          ? 'border-destructive/30 bg-destructive/5'
          : nearFull
            ? 'border-warning/30 bg-warning/5'
            : 'border-border bg-card',
      )}
    >
      <div className="flex items-baseline justify-between">
        <p className="text-sm font-medium text-foreground">
          {used} of {limit} {limit === 1 ? 'seat' : 'seats'} used
        </p>
        <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
          {plan}
        </p>
      </div>
      <div
        className="h-2 w-full overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Seats used: ${pct} percent`}
      >
        <div
          className={cn('h-full rounded-full transition-all', barColor)}
          style={{ width: `${pct}%` }}
        />
      </div>
      {isFull ? (
        <p className="text-xs text-destructive">
          You've used every seat. Remove a member or{' '}
          <Link href="/settings/billing" className="font-medium underline-offset-4 hover:underline">
            upgrade your plan
          </Link>{' '}
          to invite more.
        </p>
      ) : nearFull ? (
        <p className="text-xs text-warning">
          You're close to the seat limit.{' '}
          <Link href="/settings/billing" className="font-medium underline-offset-4 hover:underline">
            Add seats
          </Link>
          .
        </p>
      ) : null}
    </div>
  );
}
