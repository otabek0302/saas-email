/**
 * Billing API client (TASK-033 / TASK-034).
 *
 * Wraps `/v1/billing/*` endpoints. Returns typed envelopes. Mock fallback
 * served when `NEXT_PUBLIC_USE_MOCK_BILLING !== 'false'` so the UI is
 * reviewable before the API agent ships TASK-058..TASK-061.
 *
 * Stripe Checkout convention: server returns `{ url }`, client does
 * `window.location.href = url`. We never expose the Stripe secret here.
 */
import type { ApiResponse } from '@promptlab/types';
import type {
  CheckoutSession,
  CheckoutSessionInput,
  PortalSession,
  WorkspacePlan,
} from '../types';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? '/api';
const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK_BILLING !== 'false';

function mockPlan(): WorkspacePlan {
  return {
    workspace_id: 'ws_demo',
    plan: 'free',
    cycle: null,
    status: 'active',
    seat_count: 1,
    member_count: 1,
    trial_ends_at: null,
    trial_extension_used: false,
    current_period_end: null,
    cancel_at_period_end: false,
  };
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) },
    ...init,
  });
  if (!res.ok) {
    throw new Error(`Billing API ${path} failed: ${res.status} ${res.statusText}`);
  }
  const json = (await res.json()) as ApiResponse<T>;
  if (!json.success) {
    throw new Error(json.error.message ?? 'Billing request failed');
  }
  return json.data;
}

export async function getWorkspacePlan(): Promise<WorkspacePlan> {
  if (USE_MOCK) {
    return mockPlan();
  }
  return request<WorkspacePlan>(`/v1/billing/plan`);
}

export async function createCheckoutSession(
  input: CheckoutSessionInput,
): Promise<CheckoutSession> {
  if (USE_MOCK) {
    return {
      session_id: `cs_mock_${Date.now()}`,
      url: `/billing/return?mock=1&plan=${input.plan}&cycle=${input.cycle}&seats=${input.seats}`,
    };
  }
  return request<CheckoutSession>(`/v1/billing/checkout`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function createPortalSession(): Promise<PortalSession> {
  if (USE_MOCK) {
    return { url: '/billing?portal=mock' };
  }
  return request<PortalSession>(`/v1/billing/portal`, { method: 'POST' });
}

export async function cancelSubscription(): Promise<WorkspacePlan> {
  if (USE_MOCK) {
    return { ...mockPlan(), cancel_at_period_end: true };
  }
  return request<WorkspacePlan>(`/v1/billing/cancel`, { method: 'POST' });
}
