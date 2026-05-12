/**
 * EmptyState — first-run guidance.
 *
 * Worker spec §4: empty state prompts to connect a mailbox with CTA to
 * /settings/integrations. We distinguish:
 *   - `variant="no-mailbox"` (zero accounts connected — primary CTA)
 *   - `variant="no-records"` (mailbox connected, no records yet)
 *   - `variant="filtered"`   (filters yielded zero — clear filters CTA)
 */
import Link from 'next/link';
import { Inbox, Mailbox, SearchX } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface EmptyStateProps {
  variant: 'no-mailbox' | 'no-records' | 'filtered';
  onClearFilters?: () => void;
}

export function EmptyState({ variant, onClearFilters }: EmptyStateProps) {
  if (variant === 'no-mailbox') {
    return (
      <div className="flex flex-col items-center gap-4 rounded-lg border border-dashed border-border bg-card px-6 py-16 text-center">
        <div className="rounded-full bg-primary/10 p-3 text-primary">
          <Mailbox className="h-6 w-6" aria-hidden />
        </div>
        <h3 className="text-lg font-semibold text-foreground">
          Connect a mailbox to start extracting
        </h3>
        <p className="max-w-md text-sm text-muted-foreground">
          PromptLab connects to Gmail, Microsoft 365 or any IMAP inbox and
          parses every supplier email into the 14-field table below.
        </p>
        <Button asChild size="lg">
          <Link href="/settings/integrations">Connect mailbox</Link>
        </Button>
      </div>
    );
  }

  if (variant === 'filtered') {
    return (
      <div className="flex flex-col items-center gap-4 rounded-lg border border-dashed border-border bg-card px-6 py-16 text-center">
        <div className="rounded-full bg-muted p-3 text-muted-foreground">
          <SearchX className="h-6 w-6" aria-hidden />
        </div>
        <h3 className="text-lg font-semibold text-foreground">
          No records match these filters
        </h3>
        <p className="max-w-md text-sm text-muted-foreground">
          Adjust supplier, status or date range — or clear all filters to see
          every record.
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
      <div className="rounded-full bg-muted p-3 text-muted-foreground">
        <Inbox className="h-6 w-6" aria-hidden />
      </div>
      <h3 className="text-lg font-semibold text-foreground">
        No extractions yet
      </h3>
      <p className="max-w-md text-sm text-muted-foreground">
        Your mailbox is connected and ingestion is running. New supplier emails
        will appear here within a few minutes of arrival.
      </p>
    </div>
  );
}
