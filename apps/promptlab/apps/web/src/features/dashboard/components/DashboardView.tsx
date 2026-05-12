'use client';

/**
 * DashboardView — composes the (app) home page (TASK-095).
 *
 * Worker spec §6 layout:
 *   1. Trial countdown banner
 *   2. 4 summary cards (mailboxes · total · needs-review · exports)
 *   3. Recent extracts widget
 *   4. Quick actions
 *   5. Empty state on a fresh workspace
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

      {data.trial && <TrialStateCard trial={data.trial} />}

      {isFresh ? (
        <EmptyDashboard />
      ) : (
        <>
          <section
            aria-label="Summary"
            className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
          >
            <SummaryCard
              label="Connected mailboxes"
              value={data.connected_mailboxes}
              icon={Mailbox}
              href="/settings/integrations"
            />
            <SummaryCard
              label="Total extracted"
              value={data.total_extracted.toLocaleString()}
              icon={Inbox}
              href="/inbox/extracted"
              hint="All time"
            />
            <SummaryCard
              label="Needs review"
              value={data.needs_review.toLocaleString()}
              icon={AlertCircle}
              href="/inbox/extracted?status=needs-review"
              emphasis={data.needs_review > 0 ? 'warning' : 'default'}
            />
            <SummaryCard
              label="Exports this month"
              value={data.exports_this_month.toLocaleString()}
              icon={Download}
              href="/exports"
            />
          </section>

          <QuickActions />

          <RecentExtractsWidget records={data.recent_records} />
        </>
      )}
    </main>
  );
}
