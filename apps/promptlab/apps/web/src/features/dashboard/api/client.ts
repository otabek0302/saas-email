/**
 * Dashboard API client (TASK-095).
 *
 * Fetches `/v1/dashboard/summary` (single roll-up endpoint per worker
 * spec — minimizes round-trips on app boot). Mock fallback wired until
 * API agent ships TASK-095 backend handler.
 */
import type { ApiResponse } from '@promptlab/types';
import type { DashboardSummary } from '../types';
import { buildMockRecords } from '../../inbox/api/mock-data';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? '/api';
const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK_INBOX !== 'false';

export async function getDashboardSummary(): Promise<DashboardSummary> {
  if (USE_MOCK) {
    const { records, total } = await buildMockRecords({ limit: 10, sort: 'newest' });
    const needsReview = records.filter((r) => r.status === 'needs-review').length;
    return {
      connected_mailboxes: 2,
      total_extracted: total,
      needs_review: needsReview * 8, // back-extrapolate from page
      exports_this_month: 4,
      recent_records: records,
      trial: {
        plan: 'trial',
        status: 'trialing',
        trial_ends_at: new Date(Date.now() + 12 * 24 * 3600 * 1000).toISOString(),
        days_remaining: 12,
      },
    };
  }

  const res = await fetch(`${API_BASE}/v1/dashboard/summary`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`Dashboard fetch failed: ${res.status}`);
  }
  const json = (await res.json()) as ApiResponse<DashboardSummary>;
  if (!json.success) {
    throw new Error(json.error.message);
  }
  return json.data;
}
