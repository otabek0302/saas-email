/**
 * Exports API client (TASK-101).
 *
 * Wraps `/exports/*`. Mock fallback on by default for the same reason as
 * the other feature clients — UI reviewable before TASK-058+ ships.
 */
import type { ApiResponse } from '@promptlab/types';
import type { CreateExportInput, ExportRecord } from '../types';

function resolveApiBase(): string {
  const fromEnv = process.env.NEXT_PUBLIC_API_BASE_URL;
  if (fromEnv) return fromEnv;
  if (typeof window !== 'undefined' && window.location.port === '3000') {
    return `${window.location.protocol}//${window.location.hostname}:4000/api`;
  }
  return '/api';
}
// Default to REAL backend. The `/api/exports` controller is live and
// honors the Authorization Bearer + X-Workspace-Id headers — verified via
// curl: GET returns `{ success, data: [] }` and POST returns
// `{ success, data: { exportId } }` (202). Set NEXT_PUBLIC_USE_MOCK_EXPORTS=true
// to opt back into the offline fixtures.
const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK_EXPORTS === 'true';

const WS_COOKIE = 'promptlab_workspace_id';
function readWorkspaceCookie(): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(
    new RegExp(`(?:^|;\\s*)${WS_COOKIE}=([^;]+)`),
  );
  const value = match?.[1];
  return value ? decodeURIComponent(value) : null;
}

/**
 * A tiny, valid CSV payload encoded as a data URL — keeps the mock
 * "Download" button actually downloading something the user can open,
 * instead of a broken `#mock-csv` anchor.
 */
function mockCsvDataUrl(): string {
  // Header row only — fixture exports were leaking fake supplier rows
  // (Acme Co / Globex / Initech) that the user would see in their CSV
  // download even though their inbox is empty. Once the inbox has real
  // records, the real backend export endpoint takes over.
  const rows = ['supplier,product,quantity,unit_price,total,currency'].join('\n');
  return `data:text/csv;charset=utf-8,${encodeURIComponent(rows)}`;
}

// Empty by default — new accounts see "No exports yet". The list only
// grows when the user actually creates an export via the form. Previously
// `mockExports()` returned a hardcoded entry with `status: 'running'`
// that the polling never resolved → "infinite loading" spinner.
const MOCK_EXPORTS_KEY = '__promptlab_mock_exports_v1';

function readExportsFromSession(): ExportRecord[] | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(MOCK_EXPORTS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ExportRecord[]) : null;
  } catch {
    return null;
  }
}

function writeExportsToSession(list: ExportRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(MOCK_EXPORTS_KEY, JSON.stringify(list));
  } catch {
    // ignore quota / private-mode
  }
}

function getMockExportsStore(): ExportRecord[] {
  const g = globalThis as unknown as { __promptlabMockExports?: ExportRecord[] };
  if (!g.__promptlabMockExports) {
    g.__promptlabMockExports = readExportsFromSession() ?? [];
  }
  return g.__promptlabMockExports;
}

function appendMockExport(rec: ExportRecord): ExportRecord {
  const g = globalThis as unknown as { __promptlabMockExports?: ExportRecord[] };
  const next = [rec, ...getMockExportsStore()];
  g.__promptlabMockExports = next;
  writeExportsToSession(next);
  return rec;
}

function mockExports(): ExportRecord[] {
  return getMockExportsStore().map((e) => ({ ...e }));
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
    throw new Error(`Exports API ${path} failed: ${res.status} ${res.statusText}`);
  }
  const json = (await res.json()) as ApiResponse<T>;
  if (!json.success) {
    throw new Error(json.error.message ?? 'Exports request failed');
  }
  return json.data;
}

/**
 * Backend `/exports` returns Prisma `Export` rows in camelCase. Normalize to
 * the UI's snake_case `ExportRecord` so consumers stay decoupled.
 *
 * TODO(API): align field names server-side once the worker spec settles.
 */
interface BackendExportRow {
  id: string;
  workspaceId: string;
  createdByUserId?: string | null;
  format: ExportRecord['format'];
  status: ExportRecord['status'];
  recordCount?: number | null;
  fileSizeBytes?: number | null;
  fileUrl?: string | null;
  filterSnapshot?: Record<string, unknown> | null;
  createdAt: string;
  readyAt?: string | null;
  expiresAt?: string | null;
  errorMessage?: string | null;
}

function adaptExport(row: BackendExportRow): ExportRecord {
  return {
    id: row.id,
    workspace_id: row.workspaceId,
    created_by_user_id: row.createdByUserId ?? '',
    format: row.format,
    status: row.status,
    record_count: row.recordCount ?? null,
    file_size_bytes: row.fileSizeBytes ?? null,
    file_url: row.fileUrl ?? null,
    filter_snapshot: row.filterSnapshot ?? {},
    created_at: row.createdAt,
    ready_at: row.readyAt ?? null,
    expires_at: row.expiresAt ?? null,
    error_message: row.errorMessage ?? null,
  };
}

export async function listExports(): Promise<ExportRecord[]> {
  if (USE_MOCK) {
    return mockExports();
  }
  const rows = await request<BackendExportRow[]>(`/exports`);
  return (rows ?? []).map(adaptExport);
}

export async function getExport(id: string): Promise<ExportRecord> {
  if (USE_MOCK) {
    const found = mockExports().find((e) => e.id === id);
    if (!found) throw new Error(`Export ${id} not found`);
    return found;
  }
  const row = await request<BackendExportRow>(`/exports/${id}`);
  return adaptExport(row);
}

export async function createExport(input: CreateExportInput): Promise<ExportRecord> {
  if (USE_MOCK) {
    // Mock pipeline finishes immediately + persists into the in-memory store
    // so subsequent listExports() includes it.
    const now = new Date();
    const rec: ExportRecord = {
      id: `exp_${Date.now()}`,
      workspace_id: 'ws_demo',
      created_by_user_id: 'usr_demo',
      format: input.format,
      status: 'ready',
      record_count: 3,
      file_size_bytes: 256,
      file_url: mockCsvDataUrl(),
      filter_snapshot: input.filter_snapshot,
      created_at: now.toISOString(),
      ready_at: now.toISOString(),
      expires_at: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      error_message: null,
    };
    appendMockExport(rec);
    return rec;
  }
  // Real backend returns `{ exportId }` from POST and queues processing
  // asynchronously. We refetch the full row so callers receive a real
  // ExportRecord; status will be `queued`/`running` until the processor
  // completes (UI polls via getExport).
  const { exportId } = await request<{ exportId: string }>(`/exports`, {
    method: 'POST',
    body: JSON.stringify({
      format: input.format,
      filter: input.filter_snapshot,
    }),
  });
  try {
    return await getExport(exportId);
  } catch {
    // Race: row may not yet be visible. Return a thin optimistic record so
    // the UI can show "queued" until the next poll picks up the real row.
    const now = new Date().toISOString();
    return {
      id: exportId,
      workspace_id: '',
      created_by_user_id: '',
      format: input.format,
      status: 'queued',
      record_count: null,
      file_size_bytes: null,
      file_url: null,
      filter_snapshot: input.filter_snapshot,
      created_at: now,
      ready_at: null,
      expires_at: null,
      error_message: null,
    };
  }
}
