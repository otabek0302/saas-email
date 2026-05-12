'use client';

/**
 * Local field wrapper used by auth/workspace forms.
 *
 * Auth-specific because the design-system Form components may not be
 * available yet (they're being built in parallel). Encapsulates:
 *   - Label + Input pairing
 *   - aria-invalid + aria-describedby on error
 *   - Helper text + inline error message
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
};

export const FormField = React.forwardRef<HTMLInputElement, FieldProps>(
  function FormFieldImpl(
    { id, label, hint, error, required, className, ...rest }: FieldProps,
    ref: React.Ref<HTMLInputElement>,
  ) {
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
        <Input
          id={id}
          ref={ref}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          aria-required={required || undefined}
          className={cn(className)}
          {...rest}
        />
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
