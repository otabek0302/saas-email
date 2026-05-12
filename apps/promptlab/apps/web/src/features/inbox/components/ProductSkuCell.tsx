/**
 * Column 4/14: Product / SKU.
 *
 * Monospace for SKU readability. Truncate with tooltip.
 */
interface ProductSkuCellProps {
  value: string;
}

export function ProductSkuCell({ value }: ProductSkuCellProps) {
  return (
    <td role="gridcell" className="px-3 py-2 align-middle">
      <span
        title={value}
        className="block max-w-[12rem] truncate font-mono text-xs text-foreground"
      >
        {value || <span className="text-muted-foreground">—</span>}
      </span>
    </td>
  );
}
