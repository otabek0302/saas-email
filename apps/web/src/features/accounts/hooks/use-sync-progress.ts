'use client';

/**
 * Live sync-progress hook (TASK-063).
 *
 * Polls the latest sync job for an account and surfaces it as a `SyncProgress`
 * snapshot. Polls fast (1s) while the job is running and slows down to a
 * single check when there's no active sync — so visiting an integration page
 * with nothing in flight is cheap.
 *
 * The earlier mock-simulator (animating 0→240 over 5 seconds on every page
 * load) was removed; it made the page look like it was auto-syncing on every
 * visit, which contradicted the worker-spec "manual sync" flow.
 */
import { useQuery } from '@tanstack/react-query';

import { getLatestSyncJob, type ApiSyncJob } from '../api/client';
import type { SyncProgress } from '../types';

interface UseSyncProgressResult {
  progress: SyncProgress | null;
  error: string | null;
  isConnected: boolean;
}

function toSyncProgress(
  accountId: string,
  job: ApiSyncJob | null,
): SyncProgress | null {
  if (!job) return null;
  return {
    account_id: accountId,
    status:
      job.status === 'running' || job.status === 'pending'
        ? 'running'
        : job.status === 'completed'
          ? 'completed'
          : job.status === 'failed'
            ? 'error'
            : 'idle',
    messages_fetched: job.processed,
    messages_parsed: job.processed,
    estimated_total: job.total ?? job.processed,
    updated_at: new Date().toISOString(),
  };
}

export function useSyncProgress(accountId: string | null): UseSyncProgressResult {
  const query = useQuery({
    queryKey: ['accounts', accountId, 'sync', 'latest'],
    queryFn: () => getLatestSyncJob(accountId as string),
    enabled: Boolean(accountId),
    // Fast poll while a job is running so the progress bar feels live;
    // disabled otherwise so an idle page doesn't hammer the API.
    refetchInterval: (q) => {
      const j = q.state.data as ApiSyncJob | null | undefined;
      if (j && (j.status === 'pending' || j.status === 'running')) return 1500;
      return false;
    },
    refetchIntervalInBackground: false,
    staleTime: 1000,
  });

  return {
    progress: accountId ? toSyncProgress(accountId, query.data ?? null) : null,
    error: query.error ? (query.error as Error).message : null,
    isConnected: !query.isError,
  };
}
