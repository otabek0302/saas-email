/**
 * StatusBadge — three-state visual indicator for record status.
 *
 * Worker spec §4 mandates: needs-review (amber) / confirmed (green) /
 * rejected (red). Mirrored via the `--status-*` tailwind colour tokens
 * (declared in tailwind.config.ts and src/styles/globals.css).
 *
 * NOTE: builder-7-design also exports a StatusBadge; we keep ours
 * inbox-specific (3-state, record-aware) and import from this path.
 */
import type { RecordStatus } from '@promptlab/types';
import { cn } from '@/shared/lib/utils';

interface StatusBadgeProps {
  status: RecordStatus;
  className?: string;
}

const STATUS_LABEL: Record<RecordStatus, string> = {
  'needs-review': 'Needs review',
  confirmed: 'Confirmed',
  rejected: 'Rejected',
};

const STATUS_CLASSES: Record<RecordStatus, string> = {
  'needs-review':
    'bg-status-needs-review/15 text-status-needs-review ring-1 ring-status-needs-review/30',
  confirmed:
    'bg-status-confirmed/15 text-status-confirmed ring-1 ring-status-confirmed/30',
  rejected:
    'bg-status-rejected/15 text-status-rejected ring-1 ring-status-rejected/30',
};

export function StatusBadge({ status, className }: StatusBadgeProps) {
  return (
    <span
      role="status"
      aria-label={`Status: ${STATUS_LABEL[status]}`}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium',
        STATUS_CLASSES[status],
        className,
      )}
    >
      <span
        aria-hidden
        className={cn('h-1.5 w-1.5 rounded-full', {
          'bg-status-needs-review': status === 'needs-review',
          'bg-status-confirmed': status === 'confirmed',
          'bg-status-rejected': status === 'rejected',
        })}
      />
      {STATUS_LABEL[status]}
    </span>
  );
}
