'use client';

/**
 * Six-digit OTP input used by TOTP challenge + enroll-confirm.
 *
 * Per-character boxes for visual clarity. Supports paste of the full code.
 * Keyboard nav: ArrowLeft/Right, Backspace deletes & moves left.
 * Always controlled — caller owns the value to allow form integration.
 */

import * as React from 'react';
import { cn } from '@/shared/lib/utils';

interface Props {
  id?: string;
  value: string;
  onChange: (v: string) => void;
  length?: number;
  ariaLabel?: string;
  hasError?: boolean;
  autoFocus?: boolean;
  disabled?: boolean;
}

export function OtpInput({
  id = 'otp',
  value,
  onChange,
  length = 6,
  ariaLabel = '6-digit code',
  hasError,
  autoFocus,
  disabled,
}: Props) {
  const refs = React.useRef<Array<HTMLInputElement | null>>([]);
  const digits = React.useMemo(() => {
    const padded = value.padEnd(length, ' ').slice(0, length);
    return Array.from(padded).map((c) => (c === ' ' ? '' : c));
  }, [value, length]);

  function setDigit(idx: number, char: string) {
    const sanitized = char.replace(/\D/g, '').slice(0, 1);
    const next = digits.slice();
    next[idx] = sanitized;
    onChange(next.join(''));
    if (sanitized && idx < length - 1) {
      refs.current[idx + 1]?.focus();
    }
  }

  function handleKeyDown(idx: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Backspace' && !digits[idx] && idx > 0) {
      refs.current[idx - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && idx > 0) {
      e.preventDefault();
      refs.current[idx - 1]?.focus();
    } else if (e.key === 'ArrowRight' && idx < length - 1) {
      e.preventDefault();
      refs.current[idx + 1]?.focus();
    }
  }

  function handlePaste(e: React.ClipboardEvent<HTMLInputElement>) {
    const text = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, length);
    if (!text) return;
    e.preventDefault();
    onChange(text.padEnd(length, '').slice(0, length));
    const last = Math.min(text.length, length - 1);
    refs.current[last]?.focus();
  }

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      aria-invalid={hasError ? true : undefined}
      className="flex items-center gap-2"
    >
      {Array.from({ length }).map((_, i) => (
        <input
          key={i}
          ref={(el: HTMLInputElement | null) => {
            refs.current[i] = el;
          }}
          id={i === 0 ? id : undefined}
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          maxLength={1}
          disabled={disabled}
          autoFocus={autoFocus && i === 0}
          value={digits[i]}
          onChange={(e) => setDigit(i, e.target.value)}
          onKeyDown={(e) => handleKeyDown(i, e)}
          onPaste={handlePaste}
          aria-label={`Digit ${i + 1}`}
          className={cn(
            'h-12 w-10 rounded-md border bg-background text-center font-mono text-lg font-semibold',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            hasError ? 'border-destructive' : 'border-input',
            disabled && 'cursor-not-allowed opacity-50',
          )}
        />
      ))}
    </div>
  );
}
