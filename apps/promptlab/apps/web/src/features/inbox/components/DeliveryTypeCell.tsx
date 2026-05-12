/**
 * Column 9/14: Delivery type (Incoterm).
 *
 * Worker spec §4: FOB / CIF / EXW / DDP / DAP — render as small badge.
 * Distinct from currency pill: outlined, primary-tinted to read "logistics".
 */
import type { Incoterm } from '@promptlab/types';

interface DeliveryTypeCellProps {
  incoterm: Incoterm | null;
}

const INCOTERM_HELP: Record<Incoterm, string> = {
  FOB: 'Free On Board',
  CIF: 'Cost, Insurance, Freight',
  EXW: 'Ex Works',
  DDP: 'Delivered Duty Paid',
  DAP: 'Delivered At Place',
};

export function DeliveryTypeCell({ incoterm }: DeliveryTypeCellProps) {
  return (
    <td role="gridcell" className="whitespace-nowrap px-3 py-2 align-middle">
      {incoterm ? (
        <span
          title={INCOTERM_HELP[incoterm]}
          className="inline-flex items-center rounded-md border border-primary/30 bg-primary/5 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-primary"
        >
          {incoterm}
        </span>
      ) : (
        <span className="text-muted-foreground">—</span>
      )}
    </td>
  );
}
