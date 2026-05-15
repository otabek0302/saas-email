/**
 * Dashboard API client (TASK-095).
 *
 * Fetches `/dashboard/summary` (single roll-up endpoint per worker
 * spec — minimizes round-trips on app boot). Real API is now the
 * default; mock fallback is opt-in via NEXT_PUBLIC_USE_MOCK_INBOX=true
 * for local UI development without the backend running.
 *
 * Real-API path still falls back to a fresh empty-state object on any
 * error so the UI never red-toasts — new accounts simply see the
 * "Connect a mailbox" CTA.
 */
import type { ApiResponse } from '@promptlab/types';
import type { DashboardSummary } from '../types';
import { buildMockRecords } from '../../inbox/api/mock-data';
import { getWorkspacePlan } from '@/features/billing/api/client';
import { differenceInCalendarDays, parseISO } from 'date-fns';

function resolveApiBase(): string {
  const fromEnv = process.env.NEXT_PUBLIC_API_BASE_URL;
  if (fromEnv) return fromEnv;
  if (typeof window !== 'undefined' && window.location.port === '3000') {
    return `${window.location.protocol}//${window.location.hostname}:4000/api`;
  }
  return '/api';
}
const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK_INBOX === 'true';

/**
 * Build a "fresh workspace" summary — zero counts, no records, but a
 * live trial pulled from /api/billing/plan when available. Used as the
 * graceful fallback when the dashboard rollup endpoint isn't deployed
 * yet (TODO(API)) or returns an error.
 */
async function buildFreshSummary(): Promise<DashboardSummary> {
  let trial: DashboardSummary['trial'] = {
    plan: 'trial',
    status: 'trialing',
    trial_ends_at: new Date(Date.now() + 3 * 24 * 3600 * 1000).toISOString(),
    days_remaining: 3,
  };
  try {
    const plan = await getWorkspacePlan();
    if (plan.status === 'trialing' && plan.trial_ends_at) {
      trial = {
        plan: plan.plan,
        status: plan.status,
        trial_ends_at: plan.trial_ends_at,
        days_remaining: Math.max(
          0,
          differenceInCalendarDays(parseISO(plan.trial_ends_at), new Date()),
        ),
      };
    } else if (plan.status !== 'trialing') {
      trial = null;
    }
  } catch {
    // /billing/plan also down — keep the optimistic 3-day stub.
  }
  return {
    connected_mailboxes: 0,
    total_extracted: 0,
    needs_review: 0,
    exports_this_month: 0,
    recent_records: [],
    trial,
  };
}

export async function getDashboardSummary(): Promise<DashboardSummary> {
  if (USE_MOCK) {
    // Derive real counts from the in-memory mock stores so a brand-new
    // user sees zeros everywhere until they actually connect mailboxes /
    // create exports. Previously this returned hardcoded
    // `connected_mailboxes: 2 / exports_this_month: 4` which leaked
    // pretend-data into every new session.
    const { listAccounts } = await import('@/features/accounts/api/client');
    const { listExports } = await import('@/features/exports/api/client');
    const [accounts, exports, page] = await Promise.all([
      listAccounts().catch(() => []),
      listExports().catch(() => []),
      buildMockRecords({ limit: 10, sort: 'newest' }),
    ]);
    const monthAgoMs = Date.now() - 30 * 86_400_000;
    const exportsThisMonth = exports.filter(
      (e) => Date.parse(e.created_at) >= monthAgoMs,
    ).length;
    const needsReview = page.records.filter((r) => r.status === 'needs-review').length;
    return await (async () => {
      const summary: DashboardSummary = {
        connected_mailboxes: accounts.filter((a) => a.status === 'active').length,
        total_extracted: page.total,
        needs_review: needsReview,
        exports_this_month: exportsThisMonth,
        recent_records: page.records,
        trial: (await buildFreshSummary()).trial,
      };
      return summary;
    })();
  }

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (typeof window !== 'undefined') {
    try {
      const token = window.localStorage.getItem('promptlab_access_token');
      if (token) headers['Authorization'] = `Bearer ${token}`;
    } catch {
      // localStorage unavailable — fall through unauthenticated
    }
    // Workspace cookie — populated post-signin so the future
    // /api/dashboard/summary handler can scope by workspace.
    const wsMatch = typeof document !== 'undefined'
      ? document.cookie.match(/(?:^|;\s*)promptlab_workspace_id=([^;]+)/)
      : null;
    const ws = wsMatch?.[1];
    if (ws) headers['X-Workspace-Id'] = decodeURIComponent(ws);
  }
  // Backend endpoint is GET /api/dashboard/summary (DashboardController).
  // Any failure (404, network, auth) degrades to a fresh empty-state
  // summary so the user sees "Connect your first mailbox" instead of a
  // red error toast.
  try {
    const res = await fetch(`${resolveApiBase()}/dashboard/summary`, {
      credentials: 'include',
      headers,
    });
    if (!res.ok) {
      return buildFreshSummary();
    }
    const json = (await res.json()) as ApiResponse<DashboardSummary>;
    if (!json.success) {
      return buildFreshSummary();
    }
    return json.data;
  } catch {
    return buildFreshSummary();
  }
}
