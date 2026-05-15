/**
 * S13 ADMIN-SERVICE — web API client.
 *
 * Thin fetch wrapper sharing the same conventions as the audit and
 * auth clients: bearer auth from the local token store, JSON envelope
 * unwrapping, and credentials included so dev-time cookies still work.
 *
 * Every method returns a typed payload or throws — the React Query
 * hooks above translate thrown errors into UI state.
 */

import type { Plan, PlatformRole } from '@promptlab/types';

export type AdminUserStatus = 'active' | 'suspended' | 'deleted';

export interface AdminUserSummary {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: PlatformRole;
  status: AdminUserStatus;
  emailVerifiedAt: string | null;
  createdAt: string;
}

export interface AdminUserDetail extends AdminUserSummary {
  twoFactorEnabled: boolean;
  language: string;
  updatedAt: string;
  /** Plan of the user's owned workspace, or null if they have none. */
  plan: Plan | null;
  /** id of the user's owned workspace (one per user in this app). */
  ownedWorkspaceId: string | null;
}

export interface AdminWorkspaceSummary {
  id: string;
  name: string;
  slug: string;
  plan: string;
  ownerUserId: string;
  createdAt: string;
  deletedAt: string | null;
}

export interface AdminAuditEntry {
  id: string;
  workspaceId: string | null;
  actorType: string;
  actorId: string | null;
  action: string;
  targetType: string;
  targetId: string | null;
  ip: string | null;
  userAgent: string | null;
  payload: Record<string, unknown>;
  createdAt: string;
}

export interface AdminFeatureFlag {
  key: string;
  defaultEnabled: boolean;
  description: string | null;
  createdAt: string;
}

export interface AdminKpiSnapshot {
  totalUsers: number;
  activeUsers: number;
  suspendedUsers: number;
  totalWorkspaces: number;
  recentSignups: number;
}

export interface AdminPlatformOverview {
  kpis: AdminKpiSnapshot;
  flagCount: number;
  buildVersion: string;
  nodeEnv: string;
}

export interface AdminPage<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

interface ApiEnvelope<T> {
  success: boolean;
  data: T;
}

function resolveApiBase(): string {
  const fromEnv = process.env.NEXT_PUBLIC_API_BASE_URL;
  if (fromEnv) {
    return fromEnv.replace(/\/api\/?$/, '');
  }
  if (typeof window !== 'undefined' && window.location.port === '3000') {
    return `${window.location.protocol}//${window.location.hostname}:4000`;
  }
  return '';
}

function readAccessToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem('promptlab_access_token');
  } catch {
    return null;
  }
}

async function request<T>(
  path: string,
  init?: RequestInit & { query?: Record<string, string | number | undefined> },
): Promise<T> {
  const params = new URLSearchParams();
  if (init?.query) {
    for (const [key, value] of Object.entries(init.query)) {
      if (value !== undefined && value !== null && value !== '') {
        params.set(key, String(value));
      }
    }
  }
  const qs = params.toString() ? `?${params.toString()}` : '';
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    ...((init?.headers as Record<string, string>) ?? {}),
  };
  const token = readAccessToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${resolveApiBase()}/api${path}${qs}`, {
    ...init,
    headers,
    credentials: 'include',
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`admin api ${res.status}: ${body || res.statusText}`);
  }
  const json = (await res.json()) as ApiEnvelope<T>;
  if (!json.success) {
    throw new Error('admin api: unsuccessful response');
  }
  return json.data;
}

export const adminClient = {
  getKpis(): Promise<AdminKpiSnapshot> {
    return request<AdminKpiSnapshot>('/admin/kpis');
  },
  listUsers(params: {
    page?: number;
    limit?: number;
    search?: string;
  }): Promise<AdminPage<AdminUserSummary>> {
    return request<AdminPage<AdminUserSummary>>('/admin/users', {
      query: {
        page: params.page,
        limit: params.limit,
        ...(params.search ? { search: params.search } : {}),
      },
    });
  },
  getUser(id: string): Promise<AdminUserDetail> {
    return request<AdminUserDetail>(`/admin/users/${encodeURIComponent(id)}`);
  },
  suspendUser(id: string): Promise<{ id: string; status: string }> {
    return request<{ id: string; status: string }>(
      `/admin/users/${encodeURIComponent(id)}/suspend`,
      { method: 'POST', body: '{}' },
    );
  },
  unsuspendUser(id: string): Promise<{ id: string; status: string }> {
    return request<{ id: string; status: string }>(
      `/admin/users/${encodeURIComponent(id)}/unsuspend`,
      { method: 'POST', body: '{}' },
    );
  },
  updateUserPlan(
    id: string,
    plan: Plan,
  ): Promise<{ id: string; workspaceId: string; plan: Plan }> {
    return request<{ id: string; workspaceId: string; plan: Plan }>(
      `/admin/users/${encodeURIComponent(id)}/plan`,
      { method: 'PATCH', body: JSON.stringify({ plan }) },
    );
  },
  deleteUser(id: string): Promise<{ id: string; status: 'deleted' }> {
    return request<{ id: string; status: 'deleted' }>(
      `/admin/users/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    );
  },
  listWorkspaces(params: {
    page?: number;
    limit?: number;
    search?: string;
  }): Promise<AdminPage<AdminWorkspaceSummary>> {
    return request<AdminPage<AdminWorkspaceSummary>>('/admin/workspaces', {
      query: {
        page: params.page,
        limit: params.limit,
        ...(params.search ? { search: params.search } : {}),
      },
    });
  },
  listAudit(params: {
    page?: number;
    limit?: number;
    action?: string;
    actorId?: string;
  }): Promise<AdminPage<AdminAuditEntry>> {
    return request<AdminPage<AdminAuditEntry>>('/admin/audit', {
      query: {
        page: params.page,
        limit: params.limit,
        ...(params.action ? { action: params.action } : {}),
        ...(params.actorId ? { actorId: params.actorId } : {}),
      },
    });
  },
  listFeatureFlags(): Promise<AdminFeatureFlag[]> {
    return request<AdminFeatureFlag[]>('/admin/feature-flags');
  },
  toggleFeatureFlag(key: string): Promise<{ key: string; defaultEnabled: boolean }> {
    return request<{ key: string; defaultEnabled: boolean }>(
      `/admin/feature-flags/${encodeURIComponent(key)}/toggle`,
      { method: 'POST', body: '{}' },
    );
  },
  getPlatformOverview(): Promise<AdminPlatformOverview> {
    return request<AdminPlatformOverview>('/admin/super/platform');
  },
};
