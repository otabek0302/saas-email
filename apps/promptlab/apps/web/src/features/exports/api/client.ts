/**
 * Exports API client (TASK-101).
 *
 * Wraps `/v1/exports/*`. Mock fallback on by default for the same reason as
 * the other feature clients — UI reviewable before TASK-058+ ships.
 */
import type { ApiResponse } from '@promptlab/types';
import type { CreateExportInput, ExportRecord } from '../types';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? '/api';
const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK_EXPORTS !== 'false';

function mockExports(): ExportRecord[] {
  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;
  return [
    {
      id: 'exp_001',
      workspace_id: 'ws_demo',
      created_by_user_id: 'usr_demo',
      format: 'csv',
      status: 'ready',
      record_count: 1284,
      file_size_bytes: 412_000,
      file_url: '#mock-csv',
      filter_snapshot: { status: ['confirmed'] },
      created_at: new Date(now - 2 * 60 * 60 * 1000).toISOString(),
      ready_at: new Date(now - 2 * 60 * 60 * 1000 + 35_000).toISOString(),
      expires_at: new Date(now + 5 * day).toISOString(),
      error_message: null,
    },
    {
      id: 'exp_002',
      workspace_id: 'ws_demo',
      created_by_user_id: 'usr_demo',
      format: 'xlsx',
      status: 'running',
      record_count: null,
      file_size_bytes: null,
      file_url: null,
      filter_snapshot: { supplier: 'Acme Co' },
      created_at: new Date(now - 30_000).toISOString(),
      ready_at: null,
      expires_at: null,
      error_message: null,
    },
    {
      id: 'exp_003',
      workspace_id: 'ws_demo',
      created_by_user_id: 'usr_demo',
      format: 'csv',
      status: 'expired',
      record_count: 412,
      file_size_bytes: 98_000,
      file_url: null,
      filter_snapshot: {},
      created_at: new Date(now - 10 * day).toISOString(),
      ready_at: new Date(now - 10 * day + 12_000).toISOString(),
      expires_at: new Date(now - 3 * day).toISOString(),
      error_message: null,
    },
  ];
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) },
    ...init,
  });
  if (!res.ok) {
    throw new Error(`Exports API ${path} failed: ${res.status} ${res.statusText}`);
  }
  const json = (await res.json()) as ApiResponse<T>;
  if (!json.success) {
    throw new Error(json.error.message ?? 'Exports request failed');
  }
  return json.data;
}

export async function listExports(): Promise<ExportRecord[]> {
  if (USE_MOCK) {
    return mockExports();
  }
  return request<ExportRecord[]>(`/v1/exports`);
}

export async function getExport(id: string): Promise<ExportRecord> {
  if (USE_MOCK) {
    const found = mockExports().find((e) => e.id === id);
    if (!found) throw new Error(`Export ${id} not found`);
    return found;
  }
  return request<ExportRecord>(`/v1/exports/${id}`);
}

export async function createExport(input: CreateExportInput): Promise<ExportRecord> {
  if (USE_MOCK) {
    return {
      id: `exp_${Date.now()}`,
      workspace_id: 'ws_demo',
      created_by_user_id: 'usr_demo',
      format: input.format,
      status: 'queued',
      record_count: null,
      file_size_bytes: null,
      file_url: null,
      filter_snapshot: input.filter_snapshot,
      created_at: new Date().toISOString(),
      ready_at: null,
      expires_at: null,
      error_message: null,
    };
  }
  return request<ExportRecord>(`/v1/exports`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}
