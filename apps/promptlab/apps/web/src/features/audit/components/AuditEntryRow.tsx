'use client';

import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/shared/lib/utils';
import type { AuditEntry } from '../api/client';

interface AuditEntryRowProps {
  entry: AuditEntry;
  isSelected: boolean;
  onSelect: (id: string) => void;
  style?: React.CSSProperties;
}

const ACTION_VARIANT: Record<string, 'default' | 'destructive' | 'warning' | 'success' | 'secondary'> = {
  'auth.signin': 'success',
  'auth.signout': 'secondary',
  'auth.mfa.enabled': 'success',
  'connector.added': 'success',
  'connector.removed': 'destructive',
  'connector.sync.failed': 'destructive',
  'record.created': 'default',
  'record.confirmed': 'success',
  'record.rejected': 'destructive',
  'record.edited': 'warning',
  'export.created': 'default',
  'export.downloaded': 'secondary',
  'workspace.member.invited': 'default',
  'workspace.member.removed': 'destructive',
  'workspace.deleted': 'destructive',
  'account.deletion.requested': 'destructive',
  'account.deletion.restored': 'success',
  'admin.user.suspended': 'destructive',
  'admin.refund.proposed': 'warning',
  'admin.refund.approved': 'success',
  'admin.feature_flag.toggled': 'default',
};

const formatTs = (iso: string): string => {
  try {
    const d = new Date(iso);
    return d.toLocaleString();
  } catch {
    return iso;
  }
};

/**
 * Single-row presentation for a virtualized list. Receives `style` from
 * react-window-style virtualizers and renders as a `div` (NOT a `tr`)
 * because virtualized lists cannot live inside `<table>` semantics. The
 * outer table-style chrome is recreated visually with grid columns.
 */
export const AuditEntryRow = React.memo(function AuditEntryRow({
  entry,
  isSelected,
  onSelect,
  style,
}: AuditEntryRowProps) {
  const variant = ACTION_VARIANT[entry.action] ?? 'secondary';

  return (
    <div
      style={style}
      role="button"
      tabIndex={0}
      onClick={() => onSelect(entry.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(entry.id);
        }
      }}
      className={cn(
        'grid w-full cursor-pointer grid-cols-[180px_140px_200px_1fr_140px] items-center gap-3 border-b px-3 text-sm transition-colors',
        'hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        isSelected && 'bg-muted',
      )}
    >
      <span className="font-mono text-xs text-muted-foreground">
        {formatTs(entry.ts)}
      </span>
      <span className="flex items-center gap-1.5">
        <span
          className={cn(
            'h-1.5 w-1.5 rounded-full',
            entry.actorKind === 'system' && 'bg-muted-foreground',
            entry.actorKind === 'user' && 'bg-primary',
            entry.actorKind === 'admin' && 'bg-accent',
            entry.actorKind === 'connector' && 'bg-warning',
          )}
        />
        <span className="truncate text-xs">{entry.actorKind}</span>
      </span>
      <span className="truncate font-mono text-xs">{entry.actorLabel}</span>
      <Badge variant={variant} className="w-fit font-mono text-[10px]">
        {entry.action}
      </Badge>
      <span className="truncate font-mono text-xs text-muted-foreground">
        {entry.targetLabel ?? '—'}
      </span>
    </div>
  );
});
