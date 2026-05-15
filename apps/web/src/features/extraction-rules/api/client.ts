/**
 * Extraction-rules API client.
 *
 * Wraps the 7 endpoints in apps/api/src/modules/extraction-ai/handlers.ts.
 * Auth + workspace headers follow the same pattern as the inbox client
 * (apps/web/src/features/inbox/api/client.ts):
 *   - Bearer token from localStorage('promptlab_access_token')
 *   - `X-Workspace-Id` from the `promptlab_workspace_id` cookie
 *
 * NOTE: the `POST /:id/run` backend handler currently returns
 * `{ enqueued: 0 }` because the BullMQ ai-parse queue is not wired up
 * (see service.ts `runRule` stub). The UI surfaces this as a pending
 * toast — see hooks/use-rules.ts.
 */
import type { ApiResponse } from '@promptlab/types';
import type {
  CreateRuleInput,
  ExtractionRule,
  RulePreviewResult,
  RuleRunResult,
  RuleRunSnapshot,
  UpdateRuleInput,
} from '../types';

function resolveApiBase(): string {
  const fromEnv = process.env.NEXT_PUBLIC_API_BASE_URL;
  if (fromEnv) return fromEnv;
  if (typeof window !== 'undefined' && window.location.port === '3000') {
    return `${window.location.protocol}//${window.location.hostname}:4000/api`;
  }
  return '/api';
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
      // localStorage unavailable — fall through unauthenticated.
    }
    const ws = readWorkspaceCookie();
    if (ws) headers['X-Workspace-Id'] = ws;
  }

  const res = await fetch(`${resolveApiBase()}${path}`, {
    credentials: 'include',
    ...init,
    headers,
  });

  // Try to parse the envelope even on non-2xx so we can surface the
  // server-shaped error message instead of a generic status text.
  const text = await res.text();
  let parsed: ApiResponse<T> | null = null;
  try {
    parsed = text ? (JSON.parse(text) as ApiResponse<T>) : null;
  } catch {
    parsed = null;
  }

  if (!res.ok) {
    const message =
      (parsed && parsed.success === false && parsed.error?.message) ||
      `Request failed: ${res.status} ${res.statusText}`;
    throw new Error(message);
  }

  if (!parsed) {
    throw new Error('Empty response from server');
  }
  if (parsed.success === false) {
    throw new Error(parsed.error?.message ?? 'Request failed');
  }
  return parsed.data;
}

// ─── Endpoints ───────────────────────────────────────────────────────

export function listRules(): Promise<ExtractionRule[]> {
  return request<ExtractionRule[]>('/extractions/rules');
}

export function getRule(id: string): Promise<ExtractionRule> {
  return request<ExtractionRule>(`/extractions/rules/${id}`);
}

export function createRule(input: CreateRuleInput): Promise<ExtractionRule> {
  // The API DTO is `{ name, dataTypes, filters, bodyConsent }` — see
  // handlers.ts CreateRuleBody. `filters` is `Record<string, unknown>` on
  // the wire; we send the validated Zod object directly.
  return request<ExtractionRule>('/extractions/rules', {
    method: 'POST',
    body: JSON.stringify({
      name: input.name,
      dataTypes: input.dataTypes,
      filters: input.filters,
      bodyConsent: input.bodyConsent,
    }),
  });
}

export function updateRule(
  id: string,
  patch: UpdateRuleInput,
): Promise<ExtractionRule> {
  return request<ExtractionRule>(`/extractions/rules/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export function archiveRule(id: string): Promise<ExtractionRule> {
  return request<ExtractionRule>(`/extractions/rules/${id}`, {
    method: 'DELETE',
  });
}

export function previewRule(
  id: string,
  sampleSize = 50,
): Promise<RulePreviewResult> {
  return request<RulePreviewResult>(`/extractions/rules/${id}/preview`, {
    method: 'POST',
    body: JSON.stringify({ sampleSize }),
  });
}

export function runRule(
  id: string,
  rawEmailIds?: string[],
): Promise<RuleRunResult> {
  return request<RuleRunResult>(`/extractions/rules/${id}/run`, {
    method: 'POST',
    body: JSON.stringify(rawEmailIds ? { rawEmailIds } : {}),
  });
}

export function listRunsForRule(id: string): Promise<RuleRunSnapshot[]> {
  return request<RuleRunSnapshot[]>(`/extractions/rules/${id}/runs`);
}
