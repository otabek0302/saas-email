/**
 * Dashboard API client.
 *
 * Fetches `/dashboard/summary` (single roll-up endpoint per worker spec).
 * Falls back to a fresh empty-state object on any error so the UI never
 * red-toasts — new accounts simply see the "Connect a mailbox" CTA.
 */
import type { ApiResponse } from '@promptlab/types';
import type { DashboardSummary } from '../types';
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

/**
 * Build a "fresh workspace" summary — zero counts, no records, but a
 * live trial pulled from /api/billing/plan when available. Used as the
 * graceful fallback when the dashboard rollup endpoint isn't deployed
 * yet or returns an error.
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
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (typeof window !== 'undefined') {
    try {
      const token = window.localStorage.getItem('promptlab_access_token');
      if (token) headers['Authorization'] = `Bearer ${token}`;
    } catch {
      // localStorage unavailable — fall through unauthenticated
    }
    const wsMatch =
      typeof document !== 'undefined'
        ? document.cookie.match(/(?:^|;\s*)promptlab_workspace_id=([^;]+)/)
        : null;
    const ws = wsMatch?.[1];
    if (ws) headers['X-Workspace-Id'] = decodeURIComponent(ws);
  }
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
