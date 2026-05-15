'use client';

/**
 * Mailbox account detail (TASK-063).
 *
 * Shows: status badge, last sync, sync history table, sync progress
 * (live via WS hook), and pause/resume/disconnect/re-auth actions.
 */
import * as React from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { toast } from 'sonner';
import { ArrowLeft, Loader2, Pause, Play, RefreshCw } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  AccountStatusBadge,
  DisconnectDialog,
  ReauthCard,
  SyncHistoryTable,
} from '@/features/accounts/components';
import {
  useAccount,
  useDisconnectAccount,
  usePauseAccount,
  useReauthAccount,
  useResumeAccount,
  useSyncEvents,
  useTriggerSync,
} from '@/features/accounts/hooks/use-accounts';
import { useSyncProgress } from '@/features/accounts/hooks/use-sync-progress';

export default function AccountDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id ?? null;

  const { data: account, isLoading, isError, error, refetch } = useAccount(id);
  const { data: events, isLoading: eventsLoading } = useSyncEvents(id);
  const { progress } = useSyncProgress(id);

  const router = useRouter();
  const pause = usePauseAccount();
  const resume = useResumeAccount();
  const reauth = useReauthAccount();
  const disconnect = useDisconnectAccount();
  const triggerSync = useTriggerSync();
  const [syncPeriod, setSyncPeriod] = React.useState<30 | 90 | 180>(30);

  if (isLoading) {
    return (
      <main className="flex w-full max-w-6xl items-center justify-start px-6 py-6 lg:px-10">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-label="Loading" />
      </main>
    );
  }

  if (isError || !account || !id) {
    return (
      <main className="flex w-full max-w-6xl flex-col items-start gap-4 px-6 py-6 text-left lg:px-10">
        <h1 className="text-2xl font-semibold text-foreground">
          Account not found
        </h1>
        <p className="max-w-md text-sm text-muted-foreground">
          {(error as Error | undefined)?.message ??
            'The mailbox you were looking at no longer exists or you lost access.'}
        </p>
        <Button asChild>
          <Link href="/integrations">← Back to integrations</Link>
        </Button>
      </main>
    );
  }

  const isPaused = account.status === 'paused';
  const isActive = account.status === 'active';
  const showReauth = account.reauth_required || account.status === 'revoked';

  return (
    <main className="flex w-full max-w-5xl flex-col gap-6 px-6 py-5 lg:px-8">
      <header className="flex flex-col gap-2">
        <Button asChild variant="ghost" size="sm" className="-ml-2 self-start">
          <Link href="/integrations">
            <ArrowLeft className="h-4 w-4" /> Integrations
          </Link>
        </Button>

        <div className="flex flex-wrap items-start justify-between gap-4 border-b pb-4">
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
      ) : progress?.status === 'completed' && progress.messages_fetched > 0 ? (
        <section
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-success/30 p-4"
          aria-label="Sync complete"
        >
          <div className="flex flex-col gap-0.5 text-sm">
            <span className="font-medium text-success">
              <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-success align-middle" />
              Sync complete
            </span>
            <span className="text-xs text-muted-foreground">
              {progress.messages_fetched.toLocaleString()} emails fetched ·{' '}
              {progress.messages_parsed.toLocaleString()} parsed
            </span>
          </div>
          <Link
            href="/inbox/extracted"
            className="inline-flex h-9 items-center rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            View extracted data →
          </Link>
        </section>
      ) : null}

      <section
        className="flex flex-wrap items-center gap-3 rounded-lg border bg-card p-4"
        aria-label="Run sync"
      >
        <span className="text-sm font-medium text-foreground">Run sync now</span>
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          Period
          <select
            className="h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground"
            value={syncPeriod}
            onChange={(e) =>
              setSyncPeriod(Number(e.target.value) as 30 | 90 | 180)
            }
            disabled={triggerSync.isPending || progress?.status === 'running'}
          >
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
            <option value={180}>Last 180 days</option>
          </select>
        </label>
        <Button
          type="button"
          onClick={() => {
            triggerSync.mutate(
              { id: account.id, periodDays: syncPeriod },
              {
                onSuccess: () =>
                  toast.success(`Sync started — last ${syncPeriod} days`),
                onError: (err) => {
                  const code =
                    (err as { code?: string; response?: { code?: string } })
                      .code ??
                    (err as { response?: { code?: string } }).response?.code;
                  if (code === 'SYNC_ALREADY_RUNNING') {
                    toast.info('A sync is already running for this mailbox');
                  } else {
                    toast.error(`Could not start sync: ${String(err)}`);
                  }
                },
              },
            );
          }}
          disabled={triggerSync.isPending || progress?.status === 'running'}
        >
          <RefreshCw
            className={
              'h-4 w-4 ' + (triggerSync.isPending ? 'animate-spin' : '')
            }
          />
          {triggerSync.isPending ? 'Starting…' : 'Sync now'}
        </Button>
      </section>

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
          isConfirming={disconnect.isPending}
          onConfirm={async () => {
            await disconnect.mutateAsync(id);
            router.push('/integrations');
          }}
        />
      </section>

      <section className="flex flex-col gap-2.5">
        <h2 className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Sync history</h2>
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
