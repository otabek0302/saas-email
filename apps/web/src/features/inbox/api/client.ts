/**
 * Inbox extracted-records API client (TASK-093 / TASK-094).
 *
 * Wraps `/inbox/extracted` endpoints (real API controller at
 * `apps/api/src/modules/data/handlers.ts`). Returns typed envelopes. Mock fallback
 * served when `NEXT_PUBLIC_USE_MOCK_INBOX !== 'false'` so the UI is reviewable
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

function resolveApiBase(): string {
  const fromEnv = process.env.NEXT_PUBLIC_API_BASE_URL;
  if (fromEnv) return fromEnv;
  if (typeof window !== 'undefined' && window.location.port === '3000') {
    return `${window.location.protocol}//${window.location.hostname}:4000/api`;
  }
  return '/api';
}

// Default to REAL backend. The `/api/inbox/extracted` controller is live
// (apps/api/src/modules/data/handlers.ts) and verified to honor the
// Authorization Bearer + X-Workspace-Id headers, returning the envelope
// `{ success, data: rows[], meta: { total, page, limit } }`. Set
// NEXT_PUBLIC_USE_MOCK_INBOX=true to opt back into the offline fixtures.
const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK_INBOX === 'true';

const WS_COOKIE = 'promptlab_workspace_id';
function readWorkspaceCookie(): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(
    new RegExp(`(?:^|;\\s*)${WS_COOKIE}=([^;]+)`),
  );
  const value = match?.[1];
  return value ? decodeURIComponent(value) : null;
}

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

/**
 * Flatten the API's `{id, status, fields:{...14 fields}, confidence, createdAt}`
 * envelope into the web's flat `ExtractedRecord` shape (with all 14 fields at
 * the top level). Provides safe defaults for fields the API doesn't return
 * (attachments, source_email, account_label) so the row renders without
 * crashing.
 */
function flattenApiRecord(api: any): ExtractedRecord {
  const fields = (api?.fields ?? {}) as Record<string, unknown>;
  const createdAt =
    typeof api?.createdAt === 'string'
      ? api.createdAt
      : api?.createdAt instanceof Date
        ? api.createdAt.toISOString()
        : new Date().toISOString();
  return {
    id: api?.id ?? '',
    account_id: (fields['account_id'] as string) ?? '',
    account_label: (fields['account_label'] as string) ?? '',
    source_email: {
      message_id: (fields['message_id'] as string) ?? api?.rawEmailId ?? '',
      subject: (fields['subject'] as string) ?? '',
      from: (fields['from'] as string) ?? '',
      to: (fields['to'] as string[]) ?? [],
      received_at: (fields['received_at'] as string) ?? createdAt,
      body_html: (fields['body_html'] as string) ?? null,
      body_text: (fields['body_text'] as string) ?? null,
    },
    created_at: createdAt,
    updated_at: createdAt,
    llm_provider: (fields['llm_provider'] as string) ?? 'gemini_flash',
    status: (api?.status ?? 'needs-review') as ExtractedRecord['status'],
    date_received:
      (fields['date_received'] as string) ?? createdAt,
    supplier: (fields['supplier'] as string) ?? '',
    product_or_sku:
      (fields['product_or_sku'] as string | undefined) ??
      (fields['product_sku'] as string | undefined) ??
      '',
    quantity: (fields['quantity'] as number) ?? null,
    unit_price: (fields['unit_price'] as number) ?? null,
    total: (fields['total'] as number) ?? null,
    currency: (fields['currency'] as string) ?? '',
    delivery_type: (fields['delivery_type'] as any) ?? null,
    lead_time: (fields['lead_time'] as string) ?? '',
    payment_terms: (fields['payment_terms'] as string) ?? '',
    payment_method: (fields['payment_method'] as any) ?? null,
    attachments: (fields['attachments'] as ExtractedRecord['attachments']) ?? [],
    confidence: (api?.confidence ?? {}) as Record<string, number>,
  } as ExtractedRecord;
}

export async function listExtracted(
  filters: ExtractedFilters,
): Promise<PaginatedExtracted> {
  if (USE_MOCK) {
    return buildMockRecords(filters);
  }
  // API returns `{ success, data: rows[], meta: { total, page, limit } }`.
  // The row envelope ({fields, confidence}) is flattened on the client.
  const { data, meta } = await request<unknown[]>(
    `/inbox/extracted?${buildQuery(filters)}`,
  );
  const rows = Array.isArray(data) ? data : [];
  return {
    records: rows.map(flattenApiRecord),
    total: meta?.total ?? rows.length,
    page: meta?.page ?? filters.page ?? 1,
    limit: meta?.limit ?? filters.limit ?? 50,
  };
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
  // API returns `{ record, sourceEmail, editHistory }` envelope. Flatten into
  // the web's ExtractedRecord shape and merge sourceEmail when present.
  const { data } = await request<{
    record: any;
    sourceEmail: any | null;
    editHistory: unknown[];
  }>(`/inbox/extracted/${id}`);
  const base = flattenApiRecord(data?.record);
  if (data?.sourceEmail) {
    return {
      ...base,
      source_email: {
        message_id: data.sourceEmail.id ?? base.source_email.message_id,
        subject: data.sourceEmail.subject ?? '',
        from: data.sourceEmail.fromEmail ?? '',
        to: base.source_email.to,
        received_at:
          (data.sourceEmail.receivedAt as string) ?? base.source_email.received_at,
        body_html: null,
        body_text: data.sourceEmail.bodyPreview ?? null,
      },
      attachments: data.sourceEmail.attachments ?? base.attachments,
    };
  }
  return base;
}

export async function updateExtracted(
  id: string,
  patch: Partial<ExtractedRecord>,
): Promise<ExtractedRecord> {
  if (USE_MOCK) {
    const current = await getExtractedById(id);
    return { ...current, ...patch, updated_at: new Date().toISOString() };
  }
  // API expects `{ patch: {...} }` — see `handlers.ts` patchFields.
  const { data } = await request<{ fields: Partial<ExtractedRecord> }>(
    `/inbox/extracted/${id}/fields`,
    {
      method: 'PATCH',
      body: JSON.stringify({ patch }),
    },
  );
  // Merge server-confirmed fields back over the cached record. Caller will
  // refetch the full record after invalidation.
  const current = await getExtractedById(id);
  return { ...current, ...data.fields } as ExtractedRecord;
}

export async function bulkAction(
  ids: string[],
  action: BulkAction,
): Promise<{ updated: number }> {
  if (USE_MOCK) {
    return { updated: ids.length };
  }
  // API expects `{ recordIds, action }` (see data/handlers.ts BulkBody).
  const { data } = await request<{ updated: number }>(`/inbox/extracted/bulk`, {
    method: 'POST',
    body: JSON.stringify({ recordIds: ids, action }),
  });
  return data ?? { updated: 0 };
}
