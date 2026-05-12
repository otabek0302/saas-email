/**
 * Column 3/14: Supplier.
 *
 * Free-text. Truncate at column width with a tooltip for the
 * full name; supplier is the primary "what is this?" anchor.
 */
interface SupplierCellProps {
  supplier: string;
}

export function SupplierCell({ supplier }: SupplierCellProps) {
  return (
    <td role="gridcell" className="px-3 py-2 align-middle">
      <span
        title={supplier}
        className="block max-w-[14rem] truncate text-sm font-medium text-foreground"
      >
        {supplier || <span className="text-muted-foreground">—</span>}
      </span>
    </td>
  );
}
