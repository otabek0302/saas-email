'use client';

/**
 * Visual password-strength indicator used by Signup, Reset, and Change.
 *
 * Heuristic-only (not a security boundary): length, mixed case, digits,
 * symbols. The HARD requirement is enforced by Zod in the API client and
 * by the backend.
 */

import * as React from 'react';
import { cn } from '@/shared/lib/utils';

interface Props {
  value: string;
}

function scorePassword(pw: string): { score: 0 | 1 | 2 | 3 | 4; label: string } {
  if (!pw) return { score: 0, label: 'Empty' };
  let score = 0;
  if (pw.length >= 12) score += 1;
  if (/[A-Z]/.test(pw)) score += 1;
  if (/[a-z]/.test(pw) && /[0-9]/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw)) score += 1;
  const clamped = Math.min(4, score) as 0 | 1 | 2 | 3 | 4;
  const labels = ['Too short', 'Weak', 'Fair', 'Good', 'Strong'] as const;
  return { score: clamped, label: labels[clamped] };
}

export function PasswordStrengthMeter({ value }: Props) {
  const { score, label } = scorePassword(value);
  const barClass = [
    'bg-destructive',
    'bg-destructive',
    'bg-warning',
    'bg-warning',
    'bg-success',
  ][score];
  return (
    <div
      className="flex flex-col gap-1"
      aria-live="polite"
      aria-label={`Password strength: ${label}`}
    >
      <div className="flex gap-1">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className={cn(
              'h-1.5 flex-1 rounded-full',
              i < score ? barClass : 'bg-muted',
            )}
          />
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        Strength: <span className="font-medium text-foreground">{label}</span> ·
        12+ chars, mixed case, number recommended
      </p>
    </div>
  );
}
