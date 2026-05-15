/**
 * /data feature API client (generic email entities).
 *
 * Routes through real `/api/data/*` endpoints when present, otherwise
 * falls back to a sessionStorage mock. SCHEMA GAP: the backend currently
 * has no generic `email_entities` table — the existing `/api/inbox/extracted`
 * is procurement-specific. Until the API adds `/api/data` + an entities
 * table, this client stays mock-only.
 *
 * Set `NEXT_PUBLIC_USE_MOCK_DATA=false` to attempt real endpoints once
 * they ship.
 */
import type { ApiResponse } from '@promptlab/types';
import type {
  DataFilters,
  DataPatch,
  DataRecord,
  PaginatedData,
} from '../types';
import { mockGet, mockList, mockPatch } from './mock-store';

const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK_DATA !== 'false';
const WS_COOKIE = 'promptlab_workspace_id';

function resolveApiBase(): string {
  const fromEnv = process.env.NEXT_PUBLIC_API_BASE_URL;
  if (fromEnv) return fromEnv;
  if (typeof window !== 'undefined' && window.location.port === '3000') {
    return `${window.location.protocol}//${window.location.hostname}:4000/api`;
  }
  return '/api';
}

function readWorkspaceCookie(): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(
    new RegExp(`(?:^|;\\s*)${WS_COOKIE}=([^;]+)`),
  );
  const value = match?.[1];
  return value ? decodeURIComponent(value) : null;
}

function buildQuery(filters: DataFilters): string {
  const params = new URLSearchParams();
  if (filters.q) params.set('q', filters.q);
  if (filters.sender) params.set('sender', filters.sender);
  if (filters.type?.length) params.set('type', filters.type.join(','));
  if (filters.date_from) params.set('date_from', filters.date_from);
  if (filters.date_to) params.set('date_to', filters.date_to);
  if (filters.amount_min != null)
    params.set('amount_min', String(filters.amount_min));
  if (filters.amount_max != null)
    params.set('amount_max', String(filters.amount_max));
  if (filters.tags?.length) params.set('tags', filters.tags.join(','));
  if (filters.sort) params.set('sort', filters.sort);
  if (filters.page != null) params.set('page', String(filters.page));
  if (filters.limit != null) params.set('limit', String(filters.limit));
  return params.toString();
}

interface RequestResult<T> {
  data: T;
  meta: { total?: number; page?: number; limit?: number } | undefined;
}

async function request<T>(
  path: string,
  init: RequestInit = {},
): Promise<RequestResult<T>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init.headers as Record<string, string>) ?? {}),
  };
  if (typeof window !== 'undefined') {
    try {
      const token = window.localStorage.getItem('promptlab_access_token');
      if (token) headers['Authorization'] = `Bearer ${token}`;
    } catch {
      // localStorage unavailable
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
    throw new Error(`API ${path} failed: ${res.status} ${res.statusText}`);
  }
  const json = (await res.json()) as ApiResponse<T> & {
    meta?: { total?: number; page?: number; limit?: number };
  };
  if (!json.success) {
    throw new Error(json.error.message ?? 'Request failed');
  }
  return { data: json.data, meta: json.meta };
}

export async function listData(filters: DataFilters): Promise<PaginatedData> {
  if (USE_MOCK) return mockList(filters);
  const { data, meta } = await request<PaginatedData>(
    `/data?${buildQuery(filters)}`,
  );
  return {
    records: data?.records ?? [],
    facets: data?.facets ?? { senders: [], tags: [], types: [] },
    total: meta?.total ?? data?.total ?? 0,
    page: meta?.page ?? filters.page ?? 1,
    limit: meta?.limit ?? filters.limit ?? 50,
  };
}

export async function getData(id: string): Promise<DataRecord> {
  if (USE_MOCK) {
    const found = mockGet(id);
    if (!found) throw new Error(`Record ${id} not found`);
    return found;
  }
  const { data } = await request<DataRecord>(`/data/${id}`);
  return data;
}

export async function updateData(
  id: string,
  patch: DataPatch,
): Promise<DataRecord> {
  if (USE_MOCK) return mockPatch(id, patch);
  const { data } = await request<DataRecord>(`/data/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ patch }),
  });
  return data;
}

export async function tagData(id: string, tags: string[]): Promise<DataRecord> {
  return updateData(id, { tags });
}
