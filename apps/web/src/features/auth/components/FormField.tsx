'use client';

/**
 * Local field wrapper used by auth/workspace forms.
 *
 * Auth-specific because the design-system Form components may not be
 * available yet (they're being built in parallel). Encapsulates:
 *   - Label + Input pairing
 *   - aria-invalid + aria-describedby on error
 *   - Helper text + inline error message
 *   - Optional show/hide toggle when `type="password"` (`togglePassword`)
 *
 * This file is owned by the auth slice; it does NOT live under
 * `shared/components/*` (owned by builder-7-design).
 */

import * as React from 'react';
import { cn } from '@/shared/lib/utils';
import { Input, type InputProps } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

type FieldProps = Omit<InputProps, 'id'> & {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  /**
   * When `type="password"`, render an eye toggle that flips the input
   * between `password` and `text`. Defaults to `true`.
   */
  togglePassword?: boolean;
};

function EyeIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function EyeOffIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17.94 17.94A10.94 10.94 0 0 1 12 19c-7 0-11-7-11-7a19.86 19.86 0 0 1 4.22-5.06" />
      <path d="M22.54 16.88A19.84 19.84 0 0 0 23 12s-4-7-11-7a10.94 10.94 0 0 0-2.4.27" />
      <path d="M9.88 9.88A3 3 0 0 0 12 15a3 3 0 0 0 2.12-.88" />
      <line x1="2" y1="2" x2="22" y2="22" />
    </svg>
  );
}

export const FormField = React.forwardRef<HTMLInputElement, FieldProps>(
  function FormFieldImpl(
    { id, label, hint, error, required, className, type, togglePassword = true, ...rest }: FieldProps,
    ref: React.Ref<HTMLInputElement>,
  ) {
    const isPassword = type === 'password';
    const [revealed, setRevealed] = React.useState(false);
    const effectiveType = isPassword && togglePassword && revealed ? 'text' : type;

    const describedBy = error
      ? `${id}-error`
      : hint
        ? `${id}-hint`
        : undefined;

    return (
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={id} className="flex items-center gap-1">
          {label}
          {required ? <span className="text-destructive" aria-hidden>*</span> : null}
        </Label>
        <div className="relative">
          <Input
            id={id}
            ref={ref}
            type={effectiveType}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy}
            aria-required={required || undefined}
            className={cn(isPassword && togglePassword ? 'pr-10' : '', className)}
            {...rest}
          />
          {isPassword && togglePassword ? (
            <button
              type="button"
              onClick={() => setRevealed((r) => !r)}
              aria-label={revealed ? 'Hide password' : 'Show password'}
              aria-pressed={revealed}
              tabIndex={-1}
              className="absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-r-md"
            >
              {revealed ? <EyeOffIcon /> : <EyeIcon />}
            </button>
          ) : null}
        </div>
        {error ? (
          <p
            id={`${id}-error`}
            role="alert"
            className="text-xs font-medium text-destructive"
          >
            {error}
          </p>
        ) : hint ? (
          <p id={`${id}-hint`} className="text-xs text-muted-foreground">
            {hint}
          </p>
        ) : null}
      </div>
    );
  },
);
