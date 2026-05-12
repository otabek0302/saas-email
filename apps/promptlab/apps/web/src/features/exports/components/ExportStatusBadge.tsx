'use client';

/**
 * Export status pill (TASK-101).
 *
 * Maps the 6 statuses (queued / running / ready / expired / cancelled / failed)
 * to colors + labels per worker spec.
 */
import { cn } from '@/shared/lib/utils';
import type { ExportStatus } from '../types';

interface ExportStatusBadgeProps {
  status: ExportStatus;
  className?: string;
}

const META: Record<ExportStatus, { label: string; tone: string }> = {
  queued: { label: 'Queued', tone: 'bg-muted text-muted-foreground' },
  running: { label: 'Running', tone: 'bg-primary/15 text-primary' },
  ready: { label: 'Ready', tone: 'bg-success/15 text-success' },
  expired: { label: 'Expired', tone: 'bg-muted text-muted-foreground' },
  cancelled: { label: 'Cancelled', tone: 'bg-muted text-muted-foreground' },
  failed: { label: 'Failed', tone: 'bg-destructive/15 text-destructive' },
};

export function ExportStatusBadge({ status, className }: ExportStatusBadgeProps) {
  const meta = META[status];
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium',
        meta.tone,
        className,
      )}
    >
      {meta.label}
    </span>
  );
}
