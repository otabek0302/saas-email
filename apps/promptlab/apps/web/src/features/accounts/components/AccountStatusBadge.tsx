'use client';

/**
 * Account status pill (TASK-063).
 *
 * Maps the 6 connector states to colors + labels:
 *   connecting | active | paused | error | revoked | deleted
 */
import { cn } from '@/shared/lib/utils';
import type { AccountStatus } from '../types';

interface AccountStatusBadgeProps {
  status: AccountStatus;
  className?: string;
}

const META: Record<AccountStatus, { label: string; tone: string }> = {
  connecting: {
    label: 'Connecting',
    tone: 'bg-muted text-muted-foreground',
  },
  active: {
    label: 'Active',
    tone: 'bg-success/15 text-success',
  },
  paused: {
    label: 'Paused',
    tone: 'bg-muted text-muted-foreground',
  },
  error: {
    label: 'Error',
    tone: 'bg-destructive/15 text-destructive',
  },
  revoked: {
    label: 'Revoked — re-auth required',
    tone: 'bg-warning/15 text-warning',
  },
  deleted: {
    label: 'Disconnected',
    tone: 'bg-muted text-muted-foreground line-through',
  },
};

export function AccountStatusBadge({ status, className }: AccountStatusBadgeProps) {
  const meta = META[status] ?? { label: status, tone: 'bg-muted text-muted-foreground' };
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
