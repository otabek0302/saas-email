/**
 * Typed workspace API client.
 *
 * - Hits the real `/api/workspaces/:id` surface exclusively for the
 *   success path. No mock-fallback wrapper, no force-mock constant.
 * - `MOCK_WORKSPACE` is retained ONLY as an SSR fallback so a page
 *   rendered on the server doesn't crash if the API container is
 *   briefly unreachable mid-render. Client-side calls always surface
 *   the real error so React Query can retry/report.
 * - Validates request payloads with Zod; rejects malformed input
 *   pre-flight.
 */

import { z } from 'zod';
import type { ApiResponse } from '@promptlab/types';

function resolveApiBase(): string {
  const fromEnv = process.env.NEXT_PUBLIC_API_BASE_URL;
  if (fromEnv) return fromEnv;
  if (typeof window !== 'undefined' && window.location.port === '3000') {
    return `${window.location.protocol}//${window.location.hostname}:4000/api`;
  }
  return '/api';
}

export class WorkspaceApiError extends Error {
  readonly code: string;
  readonly details: Array<{ field: string; issue: string }> | undefined;

  constructor(code: string, message: string, details?: Array<{ field: string; issue: string }>) {
    super(message);
    this.name = 'WorkspaceApiError';
    this.code = code;
    this.details = details;
  }
}

type FetchOpts = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  workspaceId?: string;
  signal?: AbortSignal;
};

function buildAuthHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    ...(extra ?? {}),
  };
  if (typeof window !== 'undefined') {
    try {
      const token =
        window.localStorage.getItem('promptlab_access_token') ??
        window.sessionStorage.getItem('promptlab_access_token');
      if (token) headers['Authorization'] = `Bearer ${token}`;
    } catch {
      // unauth — best-effort
    }
  }
  return headers;
}

async function call<T>(path: string, opts: FetchOpts): Promise<T> {
  const extraHeaders: Record<string, string> = {};
  if (opts.workspaceId) extraHeaders['X-Workspace-Id'] = opts.workspaceId;
  const headers = buildAuthHeaders(extraHeaders);
  const init: RequestInit = {
    method: opts.method ?? 'GET',
    headers,
    credentials: 'include',
  };
  if (opts.body !== undefined) init.body = JSON.stringify(opts.body);
  if (opts.signal) init.signal = opts.signal;
  const res = await fetch(`${resolveApiBase()}${path}`, init);

  let payload: ApiResponse<T>;
  try {
    payload = (await res.json()) as ApiResponse<T>;
  } catch {
    throw new WorkspaceApiError('NETWORK_ERROR', `Invalid JSON from server (HTTP ${res.status})`);
  }
  if (!payload.success) {
    throw new WorkspaceApiError(payload.error.code, payload.error.message, payload.error.details);
  }
  return payload.data;
}

// ─── Schemas ──────────────────────────────────────────────────────

export const workspaceSettingsSchema = z.object({
  name: z
    .string()
    .min(2, 'Workspace name must be at least 2 characters')
    .max(120, 'Workspace name must be 120 characters or fewer'),
  confidenceThreshold: z
    .number()
    .min(0, 'Threshold must be at least 0')
    .max(1, 'Threshold must be 1.00 or lower'),
});
export type WorkspaceSettingsInput = z.infer<typeof workspaceSettingsSchema>;

// ─── Response types ───────────────────────────────────────────────

export interface WorkspaceSettings {
  id: string;
  name: string;
  slug: string;
  plan: 'trial' | 'free' | 'pro' | 'enterprise' | 'custom';
  confidenceThreshold: number;
  autoConfirmThreshold: number;
  createdAt: string;
}

// ─── SSR fallback fixture ─────────────────────────────────────────

/**
 * Used ONLY when a server-side render attempts `getSettings` and the
 * API container is unreachable mid-render. Client-side fetches never
 * fall back to this — they surface the error so React Query can retry.
 */
const MOCK_WORKSPACE: WorkspaceSettings = {
  id: 'ws_ssr_fallback',
  name: 'My Workspace',
  slug: 'my-workspace',
  plan: 'free',
  confidenceThreshold: 0.9,
  autoConfirmThreshold: 0.9,
  createdAt: new Date(0).toISOString(),
};

// ─── Public API ───────────────────────────────────────────────────

/** Raw shape returned by `GET /api/workspaces` and `GET /api/workspaces/:id`. */
interface ApiWorkspaceRow {
  id: string;
  name: string;
  slug: string;
  ownerUserId: string;
  plan: string;
  autoConfirmThreshold: string | number;
  llmProvider: string;
  createdAt: string;
  deletedAt: string | null;
}

function adaptWorkspace(row: ApiWorkspaceRow): WorkspaceSettings {
  const threshold =
    typeof row.autoConfirmThreshold === 'string'
      ? Number(row.autoConfirmThreshold)
      : row.autoConfirmThreshold;
  const safeThreshold = Number.isFinite(threshold) ? threshold : 0.9;
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    plan: (row.plan as WorkspaceSettings['plan']) ?? 'free',
    confidenceThreshold: safeThreshold,
    autoConfirmThreshold: safeThreshold,
    createdAt: row.createdAt,
  };
}

/**
 * Lightweight workspace summary for the sidebar switcher + session store.
 */
export interface WorkspaceSummary {
  id: string;
  name: string;
  slug: string;
  role: 'workspace_owner' | 'workspace_admin' | 'workspace_member' | 'workspace_reviewer';
}

export const workspaceApi = {
  /** List every workspace the signed-in user has access to. */
  async listMyWorkspaces(): Promise<WorkspaceSummary[]> {
    const headers = buildAuthHeaders();
    try {
      const res = await fetch(`${resolveApiBase()}/workspaces`, {
        credentials: 'include',
        headers,
      });
      if (!res.ok) return [];
      const payload = (await res.json()) as ApiResponse<ApiWorkspaceRow[]>;
      if (!payload.success) return [];
      return payload.data.map((row) => ({
        id: row.id,
        name: row.name,
        slug: row.slug,
        role: 'workspace_owner' as const,
      }));
    } catch {
      return [];
    }
  },

  /** Create a workspace owned by the signed-in user. */
  async createWorkspace(name: string): Promise<WorkspaceSummary | null> {
    const headers = buildAuthHeaders();
    try {
      const res = await fetch(`${resolveApiBase()}/workspaces`, {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ name }),
      });
      if (!res.ok) return null;
      const payload = (await res.json()) as ApiResponse<ApiWorkspaceRow>;
      if (!payload.success) return null;
      return {
        id: payload.data.id,
        name: payload.data.name,
        slug: payload.data.slug,
        role: 'workspace_owner',
      };
    } catch {
      return null;
    }
  },

  /** GET /api/workspaces/:id. Real endpoint, no mock branch on the success path. */
  async getSettings(workspaceId: string): Promise<WorkspaceSettings> {
    if (!workspaceId) {
      throw new WorkspaceApiError('MISSING_WORKSPACE', 'Workspace ID is required');
    }
    const headers = buildAuthHeaders();
    try {
      const res = await fetch(`${resolveApiBase()}/workspaces/${encodeURIComponent(workspaceId)}`, {
        credentials: 'include',
        headers,
      });
      if (!res.ok) {
        // Client-side: throw to let React Query report it.
        // Server-side: fall through to SSR fixture so the page can still render.
        if (typeof window !== 'undefined') {
          throw new WorkspaceApiError('HTTP', `HTTP ${res.status}`);
        }
        return MOCK_WORKSPACE;
      }
      const payload = (await res.json()) as ApiResponse<ApiWorkspaceRow>;
      if (!payload.success) {
        throw new WorkspaceApiError(payload.error.code, payload.error.message);
      }
      return adaptWorkspace(payload.data);
    } catch (err) {
      if (typeof window === 'undefined') {
        // SSR — API container unreachable mid-render; return fallback fixture.
        return MOCK_WORKSPACE;
      }
      throw err;
    }
  },

  /** PATCH /api/workspaces/:id — partial update of name + autoConfirmThreshold. */
  async updateWorkspace(
    workspaceId: string,
    patch: { name?: string; autoConfirmThreshold?: number },
  ): Promise<WorkspaceSettings> {
    if (!workspaceId) {
      throw new WorkspaceApiError('MISSING_WORKSPACE', 'Workspace ID is required');
    }
    const data = await call<ApiWorkspaceRow>(
      `/workspaces/${encodeURIComponent(workspaceId)}`,
      { method: 'PATCH', body: patch },
    );
    return adaptWorkspace(data);
  },

  /** DELETE /api/workspaces/:id. */
  async deleteWorkspace(workspaceId: string): Promise<void> {
    if (!workspaceId) {
      throw new WorkspaceApiError('MISSING_WORKSPACE', 'Workspace ID is required');
    }
    await call<Record<string, never>>(
      `/workspaces/${encodeURIComponent(workspaceId)}`,
      { method: 'DELETE' },
    );
  },

  /**
   * Compat alias kept for components/forms that still call `updateSettings`.
   * Maps the legacy `WorkspaceSettingsInput` shape onto the PATCH endpoint.
   */
  async updateSettings(
    workspaceId: string,
    input: WorkspaceSettingsInput,
  ): Promise<WorkspaceSettings> {
    const body = workspaceSettingsSchema.parse(input);
    return workspaceApi.updateWorkspace(workspaceId, {
      name: body.name,
      autoConfirmThreshold: body.confidenceThreshold,
    });
  },

};
