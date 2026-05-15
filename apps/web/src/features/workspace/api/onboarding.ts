/**
 * Onboarding + plan-quota API helpers.
 *
 * Small, self-contained client for the two read-only endpoints the
 * sidebar workspace-switcher + onboarding flow consume:
 *   - GET /api/onboarding/state       → `{ needsWorkspace, workspaces, limits }`
 *   - GET /api/workspaces/limits      → `{ plan, current, max, canCreate }`
 *
 * Intentionally lives outside `features/workspace/api/client.ts` so the
 * cleanup phase trimming dead member/invite methods can land without
 * conflicting with the new onboarding surface. Phase 3 will consolidate
 * the four-different-`call<T>` wrappers across feature clients into
 * `shared/lib/http.ts`; this file uses its own tiny fetch helper today.
 */
import type { ApiResponse } from '@promptlab/types';

export type WorkspacePlan = 'trial' | 'free' | 'pro' | 'enterprise' | 'custom';

export interface WorkspaceLimits {
  plan: WorkspacePlan;
  current: number;
  max: number;
  canCreate: boolean;
}

export interface OnboardingWorkspace {
  id: string;
  name: string;
  slug: string;
}

export interface OnboardingState {
  needsWorkspace: boolean;
  workspaces: OnboardingWorkspace[];
  limits: WorkspaceLimits;
}

/**
 * Resolve the API base URL. Mirrors the pattern in
 * `features/auth/api/client.ts` so dev (Next on :3000, API on :4000) and
 * prod (Caddy proxying `/api` to api container) both work without env config.
 */
function resolveApiBase(): string {
  const fromEnv = process.env.NEXT_PUBLIC_API_BASE_URL;
  if (fromEnv) return fromEnv;
  if (typeof window !== 'undefined' && window.location.port === '3000') {
    return `${window.location.protocol}//${window.location.hostname}:4000/api`;
  }
  return '/api';
}

const WS_COOKIE = 'promptlab_workspace_id';
const ACCESS_TOKEN_KEY = 'promptlab_access_token';

function readWorkspaceCookie(): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(
    new RegExp(`(?:^|;\\s*)${WS_COOKIE}=([^;]+)`),
  );
  const value = match?.[1];
  return value ? decodeURIComponent(value) : null;
}

function readAccessToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return (
      window.localStorage.getItem(ACCESS_TOKEN_KEY) ??
      window.sessionStorage.getItem(ACCESS_TOKEN_KEY)
    );
  } catch {
    return null;
  }
}

export class OnboardingApiError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'OnboardingApiError';
    this.code = code;
  }
}

async function fetchJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  const token = readAccessToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const ws = readWorkspaceCookie();
  if (ws) headers['X-Workspace-Id'] = ws;

  const res = await fetch(`${resolveApiBase()}${path}`, {
    method: 'GET',
    credentials: 'include',
    headers,
    signal,
  });

  let body: unknown;
  try {
    body = await res.json();
  } catch {
    throw new OnboardingApiError(
      'NETWORK_ERROR',
      `Invalid JSON from server (HTTP ${res.status})`,
    );
  }

  if (!res.ok) {
    const err =
      (body as { error?: { code?: string; message?: string } })?.error ??
      (body as { code?: string; message?: string });
    throw new OnboardingApiError(
      err?.code ?? `HTTP_${res.status}`,
      err?.message ?? `Request failed (HTTP ${res.status})`,
    );
  }

  const payload = body as ApiResponse<T>;
  if (!payload?.success) {
    const err = payload?.error;
    throw new OnboardingApiError(
      err?.code ?? 'UNKNOWN_ERROR',
      err?.message ?? 'Request failed',
    );
  }
  return payload.data;
}

/**
 * GET /api/onboarding/state — used immediately after signup to decide
 * whether the user still needs to name their first workspace.
 */
export async function getOnboardingState(signal?: AbortSignal): Promise<OnboardingState> {
  return fetchJson<OnboardingState>('/onboarding/state', signal);
}

/**
 * GET /api/workspaces/limits — drives plan-based gating of the
 * "+ Create workspace" affordance in the sidebar + onboarding page.
 */
export async function getWorkspaceLimits(signal?: AbortSignal): Promise<WorkspaceLimits> {
  return fetchJson<WorkspaceLimits>('/workspaces/limits', signal);
}
