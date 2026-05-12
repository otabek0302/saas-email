/**
 * Column 2/14: Date received.
 *
 * Renders local relative time on hover for context, formatted absolute
 * date as the primary label. ISO source from the API stays untouched.
 */
import { format, formatDistanceToNowStrict, parseISO } from 'date-fns';

interface DateReceivedCellProps {
  iso: string;
}

export function DateReceivedCell({ iso }: DateReceivedCellProps) {
  const date = parseISO(iso);
  return (
    <td role="gridcell" className="whitespace-nowrap px-3 py-2 align-middle">
      <time
        dateTime={iso}
        title={format(date, 'PPpp')}
        className="text-sm tabular-nums text-foreground"
      >
        {format(date, 'MMM d, yyyy')}
        <span className="ml-1 text-xs text-muted-foreground">
          {formatDistanceToNowStrict(date, { addSuffix: true })}
        </span>
      </time>
    </td>
  );
}
