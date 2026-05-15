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

// Linear-style: simple colored dot + text. No pill background, no ring.
const STATUS_TEXT: Record<RecordStatus, string> = {
  'needs-review': 'text-muted-foreground',
  confirmed: 'text-foreground',
  rejected: 'text-muted-foreground',
};

export function StatusBadge({ status, className }: StatusBadgeProps) {
  return (
    <span
      role="status"
      aria-label={`Status: ${STATUS_LABEL[status]}`}
      className={cn(
        'inline-flex items-center gap-1.5 text-xs font-medium',
        STATUS_TEXT[status],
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
