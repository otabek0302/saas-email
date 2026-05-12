/**
 * Column 6/14: Unit price.
 *
 * Uses Intl.NumberFormat with the row's currency for proper localization;
 * falls back to numeric-only when currency is null.
 */
interface UnitPriceCellProps {
  unitPrice: number | null;
  currency: string | null;
}

export function UnitPriceCell({ unitPrice, currency }: UnitPriceCellProps) {
  if (unitPrice == null) {
    return (
      <td role="gridcell" className="px-3 py-2 text-right align-middle text-muted-foreground">
        —
      </td>
    );
  }
  const formatter = currency
    ? new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency,
        maximumFractionDigits: 4,
      })
    : new Intl.NumberFormat('en-US', { maximumFractionDigits: 4 });
  return (
    <td role="gridcell" className="whitespace-nowrap px-3 py-2 text-right align-middle">
      <span className="text-sm tabular-nums">{formatter.format(unitPrice)}</span>
    </td>
  );
}
