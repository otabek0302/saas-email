'use client';

/**
 * DashboardView — composes the `/dashboard` home page (TASK-095).
 *
 * Single equal-height card grid:
 *   - Trial countdown card (when trialing)
 *   - 4 summary cards (mailboxes · total · needs-review · exports)
 *   - 3 quick-action cards (connect mailbox · export · needs-review)
 *
 * Recent extracts widget renders below the grid as a wide row.
 */
import { Inbox, Mailbox, Download, AlertCircle, Loader2 } from 'lucide-react';
import { useDashboardSummary } from '../hooks/use-dashboard-summary';
import { SummaryCard } from './SummaryCard';
import { RecentExtractsWidget } from './RecentExtractsWidget';
import { QuickActions } from './QuickActions';
import { EmptyDashboard } from './EmptyDashboard';
import { TrialStateCard } from './TrialStateCard';

export function DashboardView() {
  const { data, isLoading, error } = useDashboardSummary();

  if (isLoading) {
    return (
      <main className="container mx-auto flex min-h-[60vh] items-center justify-center px-4 py-6">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-hidden />
      </main>
    );
  }

  if (error || !data) {
    return (
      <main className="container mx-auto px-4 py-6">
        <p role="alert" className="rounded-md bg-destructive/10 p-4 text-sm text-destructive">
          Failed to load dashboard summary. {String(error ?? '')}
        </p>
      </main>
    );
  }

  const isFresh =
    data.connected_mailboxes === 0 && data.total_extracted === 0;

  // Card values pivot to helpful empty-state copy when the workspace is
  // brand new. Numeric value still passed for tabular-nums alignment, but
  // a hint string explains the "0".
  const mailboxValue = isFresh ? '0' : data.connected_mailboxes;
  const mailboxHint = isFresh
    ? 'Connect Gmail / Microsoft 365 / IMAP'
    : `${data.connected_mailboxes} active`;

  const extractedValue = data.total_extracted.toLocaleString();
  const extractedHint = isFresh
    ? 'No records yet — connect a mailbox to start parsing'
    : 'All time';

  const reviewValue = data.needs_review.toLocaleString();
  const reviewHint = isFresh
    ? 'Records awaiting confirmation appear here'
    : data.needs_review > 0
      ? 'Confirm or reject pending records'
      : 'You’re all caught up';

  const exportsValue = data.exports_this_month.toLocaleString();
  const exportsHint = isFresh
    ? 'Export CSV / XLSX / JSON once you have records'
    : 'This month';

  return (
    <main className="container mx-auto flex flex-col gap-6 px-4 py-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Dashboard
        </h1>
        <p className="text-sm text-muted-foreground">
          Your extraction operations at a glance.
        </p>
      </header>

      <section
        aria-label="Dashboard overview"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
      >
        {data.trial && <TrialStateCard trial={data.trial} />}
        <SummaryCard
          label="Connected mailboxes"
          value={mailboxValue}
          icon={Mailbox}
          href="/integrations"
          hint={mailboxHint}
        />
        <SummaryCard
          label="Total extracted"
          value={extractedValue}
          icon={Inbox}
          href="/inbox/extracted"
          hint={extractedHint}
        />
        <SummaryCard
          label="Needs review"
          value={reviewValue}
          icon={AlertCircle}
          href="/inbox/extracted?status=needs-review"
          hint={reviewHint}
          emphasis={data.needs_review > 0 ? 'warning' : 'default'}
        />
        <SummaryCard
          label="Exports this month"
          value={exportsValue}
          icon={Download}
          href="/exports"
          hint={exportsHint}
        />
        <QuickActions />
      </section>

      {isFresh ? (
        <EmptyDashboard />
      ) : (
        <RecentExtractsWidget records={data.recent_records} />
      )}
    </main>
  );
}
