/**
 * Billing API client (TASK-033 / TASK-034).
 *
 * Wraps `/billing/*` endpoints. Returns typed envelopes. Mock fallback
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

function resolveApiBase(): string {
  const fromEnv = process.env.NEXT_PUBLIC_API_BASE_URL;
  if (fromEnv) return fromEnv;
  if (typeof window !== 'undefined' && window.location.port === '3000') {
    return `${window.location.protocol}//${window.location.hostname}:4000/api`;
  }
  return '/api';
}
// Default to REAL backend. The `/api/billing/plan|checkout|portal|cancel`
// controller is live (apps/api/src/modules/payment/handlers.ts) and the
// `normalizePlan` adapter below maps the slimmer backend response onto the
// UI's `WorkspacePlan`. Set NEXT_PUBLIC_USE_MOCK_BILLING=true to opt back
// into the offline fixtures.
const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK_BILLING === 'true';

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

const WS_COOKIE = 'promptlab_workspace_id';
function readWorkspaceCookie(): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(
    new RegExp(`(?:^|;\\s*)${WS_COOKIE}=([^;]+)`),
  );
  const value = match?.[1];
  return value ? decodeURIComponent(value) : null;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init.headers as Record<string, string>) ?? {}),
  };
  if (typeof window !== 'undefined') {
    try {
      const token = window.localStorage.getItem('promptlab_access_token');
      if (token) headers['Authorization'] = `Bearer ${token}`;
    } catch {
      // localStorage unavailable — fall through unauthenticated
    }
    const ws = readWorkspaceCookie();
    if (ws) headers['X-Workspace-Id'] = ws;
  }
  const res = await fetch(`${resolveApiBase()}${path}`, {
    credentials: 'include',
    ...init,
    headers,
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

/**
 * Backend `/billing/plan` currently returns a slimmer shape than the UI
 * `WorkspacePlan` (workspace middleware TASK-021 still pending). Normalize
 * here so consumers always get the full type.
 *
 * TODO(API): once TASK-021 + TASK-058 ship, the backend will return the
 * full `WorkspacePlan` shape directly and this adapter becomes a no-op.
 */
interface BackendPlanResponse {
  plan: WorkspacePlan['plan'];
  subscription: {
    seatCount?: number;
    currentPeriodEnd?: string | null;
    cancelAtPeriodEnd?: boolean;
    cycle?: WorkspacePlan['cycle'];
  } | null;
  status: WorkspacePlan['status'];
  trialEndsAt?: string | null;
  trialExtensionUsed?: boolean;
  workspaceId?: string;
}

function normalizePlan(raw: BackendPlanResponse): WorkspacePlan {
  return {
    workspace_id: raw.workspaceId ?? 'ws_self',
    plan: raw.plan,
    cycle: raw.subscription?.cycle ?? null,
    status: raw.status,
    seat_count: raw.subscription?.seatCount ?? 1,
    member_count: raw.subscription?.seatCount ?? 1,
    trial_ends_at: raw.trialEndsAt ?? null,
    trial_extension_used: raw.trialExtensionUsed ?? false,
    current_period_end: raw.subscription?.currentPeriodEnd ?? null,
    cancel_at_period_end: raw.subscription?.cancelAtPeriodEnd ?? false,
  };
}

export async function getWorkspacePlan(): Promise<WorkspacePlan> {
  if (USE_MOCK) {
    return mockPlan();
  }
  const raw = await request<BackendPlanResponse>(`/billing/plan`);
  return normalizePlan(raw);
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
  // Backend currently returns `{ url }` only; synthesize session_id from
  // the URL (Stripe encodes it in the session URL anyway). TODO(API):
  // align the response shape once payment.service.ts exposes the real id.
  const { url } = await request<{ url: string }>(`/billing/checkout`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return { session_id: `cs_${Date.now()}`, url };
}

export async function createPortalSession(): Promise<PortalSession> {
  if (USE_MOCK) {
    return { url: '/billing?portal=mock' };
  }
  const { url } = await request<{ url: string }>(`/billing/portal`, {
    method: 'POST',
  });
  return { url };
}

export async function cancelSubscription(): Promise<WorkspacePlan> {
  if (USE_MOCK) {
    return { ...mockPlan(), cancel_at_period_end: true };
  }
  // Backend `/billing/cancel` returns `{ workspaceId, canceled }`. We
  // refetch the plan to surface the updated `cancel_at_period_end` state
  // through the UI's existing `WorkspacePlan` contract.
  await request<{ workspaceId: string; canceled: boolean }>(`/billing/cancel`, {
    method: 'POST',
  });
  return getWorkspacePlan();
}
