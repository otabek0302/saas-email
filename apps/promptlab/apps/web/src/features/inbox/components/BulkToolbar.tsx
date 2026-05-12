'use client';

/**
 * BulkToolbar — appears when ≥1 row is selected.
 *
 * Worker spec §4: Confirm / Reject / Re-parse actions. Renders inline
 * with the count + a clear-selection control. Sticky so it stays visible
 * while scrolling a long result set.
 */
import { Check, RefreshCcw, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { BulkAction } from '../types';

interface BulkToolbarProps {
 selectedCount: number;
 onAction: (action: BulkAction) => void;
 onClear: () => void;
 pending?: BulkAction | null;
}

export function BulkToolbar({
 selectedCount,
 onAction,
 onClear,
 pending = null,
}: BulkToolbarProps) {
 if (selectedCount === 0) return null;

 return (
 <div
 role="toolbar"
 aria-label="Bulk actions"
 className="sticky top-2 z-20 flex items-center gap-3 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2"
 >
 <span className="text-sm font-medium text-foreground">
 {selectedCount} selected
 </span>
 <div className="flex items-center gap-2">
 <Button
 variant="default"
 size="sm"
 disabled={pending !== null}
 onClick={() => onAction('confirm')}
 >
 <Check className="h-3.5 w-3.5" aria-hidden />
 Confirm
 </Button>
 <Button
 variant="destructive"
 size="sm"
 disabled={pending !== null}
 onClick={() => onAction('reject')}
 >
 <X className="h-3.5 w-3.5" aria-hidden />
 Reject
 </Button>
 <Button
 variant="outline"
 size="sm"
 disabled={pending !== null}
 onClick={() => onAction('reparse')}
 >
 <RefreshCcw className="h-3.5 w-3.5" aria-hidden />
 Re-parse
 </Button>
 </div>
 <Button
 variant="ghost"
 size="sm"
 onClick={onClear}
 className="ml-auto text-xs text-muted-foreground"
 >
 Clear selection
 </Button>
 </div>
 );
}
