/**
 * Column 5/14: Quantity.
 *
 * Right-aligned, tabular numerals so columns line up across rows.
 */
interface QuantityCellProps {
  quantity: number | null;
}

const FORMATTER = new Intl.NumberFormat('en-US');

export function QuantityCell({ quantity }: QuantityCellProps) {
  return (
    <td role="gridcell" className="whitespace-nowrap px-3 py-2 text-right align-middle">
      {quantity == null ? (
        <span className="text-muted-foreground">—</span>
      ) : (
        <span className="text-sm tabular-nums">{FORMATTER.format(quantity)}</span>
      )}
    </td>
  );
}
