/**
 * Column 8/14: Currency.
 *
 * ISO 4217 (USD/EUR/CNY/...). Monospace small pill so the eye lands on
 * the symbol fast.
 */
interface CurrencyCellProps {
  currency: string | null;
}

export function CurrencyCell({ currency }: CurrencyCellProps) {
  return (
    <td role="gridcell" className="whitespace-nowrap px-3 py-2 align-middle">
      {currency ? (
        <span className="inline-flex items-center rounded-md bg-muted px-1.5 py-0.5 font-mono text-[11px] font-medium text-foreground">
          {currency}
        </span>
      ) : (
        <span className="text-muted-foreground">—</span>
      )}
    </td>
  );
}
