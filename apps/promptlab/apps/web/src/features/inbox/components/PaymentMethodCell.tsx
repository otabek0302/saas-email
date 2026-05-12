/**
 * Column 12/14: Payment method.
 *
 * Worker spec §4 — T/T, SWIFT, LC, ACH, PayPal. Monospace pill to
 * read as a clearance code.
 */
import type { PaymentMethod } from '@promptlab/types';

interface PaymentMethodCellProps {
  method: PaymentMethod | null;
}

export function PaymentMethodCell({ method }: PaymentMethodCellProps) {
  return (
    <td role="gridcell" className="whitespace-nowrap px-3 py-2 align-middle">
      {method ? (
        <span className="inline-flex items-center rounded-md bg-muted px-1.5 py-0.5 font-mono text-[11px] font-medium text-foreground">
          {method}
        </span>
      ) : (
        <span className="text-muted-foreground">—</span>
      )}
    </td>
  );
}
