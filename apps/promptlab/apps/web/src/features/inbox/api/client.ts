/**
 * Inbox extracted-records API client (TASK-093 / TASK-094).
 *
 * Wraps `/v1/extracted` endpoints. Returns typed envelopes. Mock fallback
 * served when `NEXT_PUBLIC_USE_MOCK_INBOX=true` so the UI is reviewable
 * before the API agent ships TASK-058..TASK-061.
 *
 * TODO(api-handoff): swap mock fallback for real fetch once API confirms.
 */
import type { ApiResponse } from '@promptlab/types';
import type {
  BulkAction,
  ExtractedFilters,
  ExtractedRecord,
  PaginatedExtracted,
} from '../types';
import { buildMockRecords } from './mock-data';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? '/api';
const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK_INBOX !== 'false';

function buildQuery(filters: ExtractedFilters): string {
  const params = new URLSearchParams();
  if (filters.supplier) params.set('supplier', filters.supplier);
  if (filters.status?.length) params.set('status', filters.status.join(','));
  if (filters.date_from) params.set('date_from', filters.date_from);
  if (filters.date_to) params.set('date_to', filters.date_to);
  if (filters.confidence_min != null)
    params.set('confidence_min', String(filters.confidence_min));
  if (filters.confidence_max != null)
    params.set('confidence_max', String(filters.confidence_max));
  if (filters.sort) params.set('sort', filters.sort);
  if (filters.page != null) params.set('page', String(filters.page));
  if (filters.limit != null) params.set('limit', String(filters.limit));
  return params.toString();
}

async function request<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) },
    ...init,
  });
  if (!res.ok) {
    throw new Error(`API ${path} failed: ${res.status} ${res.statusText}`);
  }
  const json = (await res.json()) as ApiResponse<T>;
  if (!json.success) {
    throw new Error(json.error.message ?? 'Request failed');
  }
  return json.data;
}

export async function listExtracted(
  filters: ExtractedFilters,
): Promise<PaginatedExtracted> {
  if (USE_MOCK) {
    return buildMockRecords(filters);
  }
  return request<PaginatedExtracted>(`/v1/extracted?${buildQuery(filters)}`);
}

export async function getExtractedById(id: string): Promise<ExtractedRecord> {
  if (USE_MOCK) {
    const { records } = await buildMockRecords({});
    const found = records.find((r) => r.id === id);
    if (!found) {
      throw new Error(`Record ${id} not found`);
    }
    return found;
  }
  return request<ExtractedRecord>(`/v1/extracted/${id}`);
}

export async function updateExtracted(
  id: string,
  patch: Partial<ExtractedRecord>,
): Promise<ExtractedRecord> {
  if (USE_MOCK) {
    const current = await getExtractedById(id);
    return { ...current, ...patch, updated_at: new Date().toISOString() };
  }
  return request<ExtractedRecord>(`/v1/extracted/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export async function bulkAction(
  ids: string[],
  action: BulkAction,
): Promise<{ updated: number }> {
  if (USE_MOCK) {
    return { updated: ids.length };
  }
  return request<{ updated: number }>(`/v1/extracted/bulk`, {
    method: 'POST',
    body: JSON.stringify({ ids, action }),
  });
}
