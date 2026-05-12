'use client';

/**
 * SeatPicker (TASK-033).
 *
 * Required only for Enterprise checkout per worker spec §2: default = the
 * workspace's current member count, but the buyer can override (e.g. they
 * plan to invite N more seats before billing locks).
 *
 * Controlled — owner owns the seats state. Min = 1, Max = 9999 (defensive).
 */
import * as React from 'react';
import { Minus, Plus } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/shared/lib/utils';

interface SeatPickerProps {
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
  label?: string;
  helperText?: string;
  className?: string;
}

export function SeatPicker({
  value,
  onChange,
  min = 1,
  max = 9999,
  label = 'Seats',
  helperText,
  className,
}: SeatPickerProps) {
  const clamp = (next: number) => {
    if (Number.isNaN(next)) return min;
    return Math.max(min, Math.min(max, Math.floor(next)));
  };

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <label
        htmlFor="seat-picker-input"
        className="text-sm font-medium text-foreground"
      >
        {label}
      </label>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="Decrease seats"
          onClick={() => onChange(clamp(value - 1))}
          disabled={value <= min}
        >
          <Minus className="h-4 w-4" />
        </Button>
        <Input
          id="seat-picker-input"
          type="number"
          inputMode="numeric"
          value={value}
          min={min}
          max={max}
          onChange={(e) => onChange(clamp(Number(e.target.value)))}
          className="w-20 text-center"
        />
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="Increase seats"
          onClick={() => onChange(clamp(value + 1))}
          disabled={value >= max}
        >
          <Plus className="h-4 w-4" />
        </Button>
      </div>
      {helperText ? (
        <p className="text-xs text-muted-foreground">{helperText}</p>
      ) : null}
    </div>
  );
}
