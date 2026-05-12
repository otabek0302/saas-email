'use client';

/**
 * Column 13/14: Attachments.
 *
 * Count badge (clickable). Worker spec: count + clickable to expand —
 * defers expansion to the side panel; here we surface a button that
 * opens the panel via the supplied `onExpand` handler.
 */
import { Paperclip } from 'lucide-react';
import { cn } from '@/shared/lib/utils';

interface AttachmentsCellProps {
  count: number;
  onExpand?: () => void;
}

export function AttachmentsCell({ count, onExpand }: AttachmentsCellProps) {
  return (
    <td role="gridcell" className="whitespace-nowrap px-3 py-2 align-middle">
      {count > 0 ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onExpand?.();
          }}
          className={cn(
            'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium',
            'text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          )}
          aria-label={`${count} attachment${count === 1 ? '' : 's'} — expand`}
        >
          <Paperclip className="h-3.5 w-3.5" aria-hidden />
          {count}
        </button>
      ) : (
        <span className="text-muted-foreground">—</span>
      )}
    </td>
  );
}
