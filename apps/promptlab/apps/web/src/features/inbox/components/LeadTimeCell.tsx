/**
 * Column 10/14: Lead time.
 *
 * Free text e.g. "30 days", "8-10 weeks". Truncate gracefully.
 */
interface LeadTimeCellProps {
  leadTime: string | null;
}

export function LeadTimeCell({ leadTime }: LeadTimeCellProps) {
  return (
    <td role="gridcell" className="whitespace-nowrap px-3 py-2 align-middle">
      {leadTime ? (
        <span className="text-sm text-foreground">{leadTime}</span>
      ) : (
        <span className="text-muted-foreground">—</span>
      )}
    </td>
  );
}
