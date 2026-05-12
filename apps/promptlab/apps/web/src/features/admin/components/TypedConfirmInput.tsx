'use client';

import * as React from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/shared/lib/utils';
import { Check, AlertTriangle } from 'lucide-react';

interface TypedConfirmInputProps {
  /** The literal string the user must type to confirm. */
  expected: string;
  /** Controlled value of the input. */
  value: string;
  /** Setter for the controlled value. */
  onValueChange: (next: string) => void;
  /** Visible label, e.g. "Type ACME-CORP to confirm". */
  label: string;
  /** Visible helper text shown below the input. */
  helper?: string;
  /** Whether the input should be case-sensitive (default true). */
  caseSensitive?: boolean;
  id?: string;
}

/**
 * Typed-confirm input.
 *
 * Used by Delete Workspace + Delete Account flows (TASK-131 acceptance:
 * "typed-confirm requires user to type workspace name (or 'DELETE') to
 * enable submit"). Reports `data-confirmed="true"` on the wrapper when the
 * value matches, so parent forms can disable the submit button via a
 * derived `isMatched` boolean.
 */
export function TypedConfirmInput({
  expected,
  value,
  onValueChange,
  label,
  helper,
  caseSensitive = true,
  id,
}: TypedConfirmInputProps) {
  const reactId = React.useId();
  const inputId = id ?? `typed-confirm-${reactId}`;

  const normalizedValue = caseSensitive ? value : value.toUpperCase();
  const normalizedExpected = caseSensitive ? expected : expected.toUpperCase();
  const isMatched = normalizedValue === normalizedExpected;
  const isPartial = !isMatched && value.length > 0;

  return (
    <div className="space-y-2" data-confirmed={isMatched ? 'true' : 'false'}>
      <Label htmlFor={inputId} className="text-sm font-medium">
        {label}
      </Label>
      <div className="relative">
        <Input
          id={inputId}
          value={value}
          onChange={(e) =>
            onValueChange(caseSensitive ? e.target.value : e.target.value.toUpperCase())
          }
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          className={cn(
            'pr-10 font-mono',
            isPartial && 'border-warning focus-visible:ring-warning',
            isMatched && 'border-success focus-visible:ring-success',
          )}
          aria-invalid={isPartial}
          aria-describedby={`${inputId}-helper`}
        />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2">
          {isMatched ? (
            <Check className="h-4 w-4 text-success" aria-label="Match" />
          ) : isPartial ? (
            <AlertTriangle className="h-4 w-4 text-warning" aria-label="Mismatch" />
          ) : null}
        </span>
      </div>
      {helper && (
        <p
          id={`${inputId}-helper`}
          className={cn(
            'text-xs',
            isPartial ? 'text-warning' : 'text-muted-foreground',
          )}
        >
          {helper}
        </p>
      )}
    </div>
  );
}

/**
 * Hook variant for callers who prefer the controlled-state primitive.
 */
export const useTypedConfirm = (expected: string, caseSensitive = true) => {
  const [value, setValue] = React.useState('');
  const normalizedValue = caseSensitive ? value : value.toUpperCase();
  const normalizedExpected = caseSensitive ? expected : expected.toUpperCase();
  const isMatched = normalizedValue === normalizedExpected;
  return { value, setValue, isMatched } as const;
};
