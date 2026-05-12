'use client';

/**
 * Mailbox account detail (TASK-063).
 *
 * Shows: status badge, last sync, sync history table, sync progress
 * (live via WS hook), and pause/resume/disconnect/re-auth actions.
 */
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Loader2, Pause, Play } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  AccountStatusBadge,
  DisconnectDialog,
  ReauthCard,
  SyncHistoryTable,
} from '@/features/accounts/components';
import {
  useAccount,
  usePauseAccount,
  useReauthAccount,
  useResumeAccount,
  useSyncEvents,
} from '@/features/accounts/hooks/use-accounts';
import { useSyncProgress } from '@/features/accounts/hooks/use-sync-progress';

export default function AccountDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id ?? null;

  const { data: account, isLoading, isError, error, refetch } = useAccount(id);
  const { data: events, isLoading: eventsLoading } = useSyncEvents(id);
  const { progress } = useSyncProgress(id);

  const pause = usePauseAccount();
  const resume = useResumeAccount();
  const reauth = useReauthAccount();

  if (isLoading) {
    return (
      <main className="container mx-auto flex min-h-[50vh] items-center justify-center px-4 py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-label="Loading" />
      </main>
    );
  }

  if (isError || !account || !id) {
    return (
      <main className="container mx-auto flex min-h-[50vh] flex-col items-center justify-center gap-4 px-4 py-12 text-center">
        <h1 className="text-2xl font-semibold text-foreground">
          Account not found
        </h1>
        <p className="max-w-md text-sm text-muted-foreground">
          {(error as Error | undefined)?.message ??
            'The mailbox you were looking at no longer exists or you lost access.'}
        </p>
        <Button asChild>
          <Link href="/settings/integrations">← Back to integrations</Link>
        </Button>
      </main>
    );
  }

  const isPaused = account.status === 'paused';
  const isActive = account.status === 'active';
  const showReauth = account.reauth_required || account.status === 'revoked';

  return (
    <main className="container mx-auto flex flex-col gap-8 px-4 py-10">
      <header className="flex flex-col gap-3">
        <Button asChild variant="ghost" size="sm" className="self-start">
          <Link href="/settings/integrations">
            <ArrowLeft className="h-4 w-4" /> Integrations
          </Link>
        </Button>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-semibold text-foreground">
              {account.email}
            </h1>
            <p className="text-sm text-muted-foreground">
              {account.provider === 'gmail'
                ? 'Gmail'
                : account.provider === 'microsoft365'
                  ? 'Microsoft 365'
                  : 'IMAP'}{' '}
              · Backfill window: {account.backfill_window} days
            </p>
          </div>
          <AccountStatusBadge status={account.status} />
        </div>
      </header>

      {showReauth ? (
        <ReauthCard
          email={account.email}
          onReauth={() => reauth.mutate(account.id)}
          isPending={reauth.isPending}
          errorMessage={account.error_message}
        />
      ) : null}

      {progress?.status === 'running' ? (
        <section
          className="rounded-lg border bg-card p-4"
          aria-label="Live sync progress"
        >
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium text-foreground">Sync in progress</span>
            <span className="font-mono text-xs text-muted-foreground">
              {progress.messages_parsed.toLocaleString()} /{' '}
              {(progress.estimated_total ?? progress.messages_fetched).toLocaleString()} parsed
            </span>
          </div>
          <div
            className="mt-2 h-2 w-full overflow-hidden rounded-full bg-muted"
            role="progressbar"
            aria-valuenow={progress.messages_parsed}
            aria-valuemin={0}
            aria-valuemax={progress.estimated_total ?? 100}
          >
            <div
              className="h-full bg-primary transition-all"
              style={{
                width: `${Math.min(100, Math.round(((progress.messages_parsed) / Math.max(1, progress.estimated_total ?? 1)) * 100))}%`,
              }}
            />
          </div>
        </section>
      ) : null}

      <section className="flex flex-wrap items-center gap-3">
        {isActive ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => pause.mutate(account.id)}
            disabled={pause.isPending}
          >
            <Pause className="h-4 w-4" /> Pause sync
          </Button>
        ) : isPaused ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => resume.mutate(account.id)}
            disabled={resume.isPending}
          >
            <Play className="h-4 w-4" /> Resume sync
          </Button>
        ) : null}

        <DisconnectDialog
          account={account}
          onConfirm={async () => {
            // Hand-off to the admin-misc agent's Process C dialog; for now
            // we just trigger a refetch so the row disappears on a real BE.
            await refetch();
          }}
        />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-base font-semibold text-foreground">Sync history</h2>
        {eventsLoading ? (
          <div className="flex items-center justify-center rounded-lg border border-dashed p-8">
            <Loader2
              className="h-4 w-4 animate-spin text-muted-foreground"
              aria-label="Loading"
            />
          </div>
        ) : (
          <SyncHistoryTable events={events ?? []} />
        )}
      </section>
    </main>
  );
}
