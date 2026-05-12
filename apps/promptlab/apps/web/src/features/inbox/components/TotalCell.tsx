/**
 * Column 7/14: Total (quantity × unit price).
 *
 * Bolded — totals are what procurement reads first.
 */
interface TotalCellProps {
  total: number | null;
  currency: string | null;
}

export function TotalCell({ total, currency }: TotalCellProps) {
  if (total == null) {
    return (
      <td role="gridcell" className="px-3 py-2 text-right align-middle text-muted-foreground">
        —
      </td>
    );
  }
  const formatter = currency
    ? new Intl.NumberFormat('en-US', { style: 'currency', currency })
    : new Intl.NumberFormat('en-US');
  return (
    <td role="gridcell" className="whitespace-nowrap px-3 py-2 text-right align-middle">
      <span className="text-sm font-semibold tabular-nums">{formatter.format(total)}</span>
    </td>
  );
}
