/**
 * Column 11/14: Payment terms.
 *
 * Free text e.g. "30% advance, 70% on BL". Wide column, truncate
 * with full-text tooltip.
 */
interface PaymentTermsCellProps {
  terms: string | null;
}

export function PaymentTermsCell({ terms }: PaymentTermsCellProps) {
  return (
    <td role="gridcell" className="px-3 py-2 align-middle">
      {terms ? (
        <span
          title={terms}
          className="block max-w-[16rem] truncate text-sm text-foreground"
        >
          {terms}
        </span>
      ) : (
        <span className="text-muted-foreground">—</span>
      )}
    </td>
  );
}
