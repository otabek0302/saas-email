'use client';

/**
 * UpgradeButton (TASK-033).
 *
 * Encapsulates the "kick off Stripe Checkout" interaction. Disabled
 * + loading state, surfaces server errors via tooltip-style helper.
 *
 * The caller decides plan/cycle/seats — we don't compute pricing here.
 */
import * as React from 'react';
import { Loader2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { useCheckout } from '../hooks/use-plan';
import type { CheckoutSessionInput } from '../types';

interface UpgradeButtonProps {
  input: CheckoutSessionInput;
  children: React.ReactNode;
  variant?: 'default' | 'outline' | 'accent';
  fullWidth?: boolean;
  disabled?: boolean;
  /** Optional explicit click handler (used by Custom plan for mailto). */
  onClick?: () => void;
}

export function UpgradeButton({
  input,
  children,
  variant = 'default',
  fullWidth = true,
  disabled = false,
  onClick,
}: UpgradeButtonProps) {
  const checkout = useCheckout();

  const handleClick = () => {
    if (onClick) {
      onClick();
      return;
    }
    checkout.mutate(input);
  };

  return (
    <div className="flex flex-col gap-1.5">
      <Button
        type="button"
        variant={variant}
        onClick={handleClick}
        disabled={disabled || checkout.isPending}
        className={fullWidth ? 'w-full' : undefined}
      >
        {checkout.isPending ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Redirecting…
          </>
        ) : (
          children
        )}
      </Button>
      {checkout.isError ? (
        <p className="text-xs text-destructive" role="alert">
          {(checkout.error as Error).message ?? 'Checkout failed. Try again.'}
        </p>
      ) : null}
    </div>
  );
}
