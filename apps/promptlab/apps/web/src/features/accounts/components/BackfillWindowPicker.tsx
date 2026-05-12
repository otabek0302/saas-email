'use client';

/**
 * Backfill window picker (TASK-063).
 *
 * Worker spec §3 mandates a segmented control with 30 / 90 / 180 days. The
 * choice freezes at first connect — buyer can change it later but it
 * triggers a fresh full backfill.
 */
import { BACKFILL_WINDOWS, type BackfillWindow } from '@promptlab/types';

import { cn } from '@/shared/lib/utils';

interface BackfillWindowPickerProps {
  value: BackfillWindow;
  onChange: (next: BackfillWindow) => void;
  label?: string;
  helperText?: string;
  className?: string;
}

export function BackfillWindowPicker({
  value,
  onChange,
  label = 'Backfill window',
  helperText = 'How far back should we fetch and parse historical mail?',
  className,
}: BackfillWindowPickerProps) {
  return (
    <fieldset className={cn('flex flex-col gap-2', className)}>
      <legend className="text-sm font-medium text-foreground">{label}</legend>
      <div
        role="radiogroup"
        aria-label={label}
        className="inline-flex items-center rounded-full border bg-card p-1"
      >
        {BACKFILL_WINDOWS.map((option) => {
          const active = value === option;
          return (
            <button
              type="button"
              role="radio"
              aria-checked={active}
              key={option}
              onClick={() => onChange(option)}
              className={cn(
                'rounded-full px-4 py-1.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                active
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {option} days
            </button>
          );
        })}
      </div>
      {helperText ? (
        <p className="text-xs text-muted-foreground">{helperText}</p>
      ) : null}
    </fieldset>
  );
}
