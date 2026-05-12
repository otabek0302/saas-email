/**
 * Column 1/14: Status.
 *
 * Per worker spec §4 — three-state badge (needs-review amber /
 * confirmed green / rejected red). Single-responsibility component;
 * keep rendering thin so virtualization stays cheap.
 */
import type { RecordStatus } from '@promptlab/types';
import { StatusBadge } from '@/shared/components/status-badge';

interface StatusCellProps {
  status: RecordStatus;
}

export function StatusCell({ status }: StatusCellProps) {
  return (
    <td role="gridcell" className="whitespace-nowrap px-3 py-2 align-middle">
      <StatusBadge status={status} />
    </td>
  );
}
