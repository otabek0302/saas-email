/**
 * EmptyDataState — empty state for the generic /data view.
 *
 * Spec step 5: "Connect a mailbox to start" with CTA to /integrations.
 * Three variants:
 *   - `no-mailbox`: zero accounts connected (primary first-run CTA)
 *   - `filtered`: filters returned zero — offer to clear filters
 */
import Link from 'next/link';
import { Mailbox, SearchX } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface EmptyDataStateProps {
  variant: 'no-mailbox' | 'filtered';
  onClearFilters?: () => void;
}

export function EmptyDataState({
  variant,
  onClearFilters,
}: EmptyDataStateProps) {
  if (variant === 'filtered') {
    return (
      <div className="flex flex-col items-center gap-4 rounded-lg border border-dashed border-border bg-card px-6 py-16 text-center">
        <div className="rounded-full bg-muted p-3 text-muted-foreground">
          <SearchX className="h-6 w-6" aria-hidden />
        </div>
        <h3 className="text-lg font-semibold text-foreground">
          No data matches these filters
        </h3>
        <p className="max-w-md text-sm text-muted-foreground">
          Try a different search term, sender, type, or clear all filters.
        </p>
        {onClearFilters && (
          <Button variant="outline" onClick={onClearFilters}>
            Clear filters
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-4 rounded-lg border border-dashed border-border bg-card px-6 py-16 text-center">
      <div className="rounded-full bg-primary/10 p-3 text-primary">
        <Mailbox className="h-6 w-6" aria-hidden />
      </div>
      <h3 className="text-lg font-semibold text-foreground">
        Connect a mailbox to start
      </h3>
      <p className="max-w-md text-sm text-muted-foreground">
        Once a mailbox is connected, PromptLab will parse every incoming
        email into structured contacts, invoices, and attachments — all
        searchable, taggable, and exportable.
      </p>
      <Button asChild size="lg">
        <Link href="/integrations">Connect a mailbox to start parsing</Link>
      </Button>
    </div>
  );
}
