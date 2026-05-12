'use client';

/**
 * ActionBar — confirm / reject / re-parse for a single record (side panel).
 *
 * Distinct from BulkToolbar: this is the per-record decision footer
 * shown at the bottom of the detail sheet.
 */
import { Check, RefreshCcw, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { BulkAction } from '../types';

interface ActionBarProps {
  onAction: (action: BulkAction) => void;
  busy?: boolean;
  currentStatus: 'needs-review' | 'confirmed' | 'rejected';
}

export function ActionBar({ onAction, busy = false, currentStatus }: ActionBarProps) {
  return (
    <footer className="sticky bottom-0 left-0 right-0 flex flex-wrap items-center gap-2 border-t border-border bg-card p-3">
      <Button
        variant="default"
        disabled={busy || currentStatus === 'confirmed'}
        onClick={() => onAction('confirm')}
      >
        <Check className="h-4 w-4" aria-hidden />
        Confirm
      </Button>
      <Button
        variant="destructive"
        disabled={busy || currentStatus === 'rejected'}
        onClick={() => onAction('reject')}
      >
        <X className="h-4 w-4" aria-hidden />
        Reject
      </Button>
      <Button
        variant="outline"
        disabled={busy}
        onClick={() => onAction('reparse')}
      >
        <RefreshCcw className="h-4 w-4" aria-hidden />
        Re-parse
      </Button>
      <span className="ml-auto text-xs text-muted-foreground">
        Changes save automatically
      </span>
    </footer>
  );
}
