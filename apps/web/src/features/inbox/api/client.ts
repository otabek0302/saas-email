/**
 * Inbox extracted-records API client.
 *
 * Wraps `/inbox/extracted` endpoints (real API controller at
 * `apps/api/src/modules/data/handlers.ts`). Returns typed envelopes.
 */
import type { ApiResponse } from '@promptlab/types';
import type {
  BulkAction,
  ExtractedFilters,
  ExtractedRecord,
  PaginatedExtracted,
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
 * the top level). Provides safe defaults for fields the API doesn't return.
 */
function flattenApiRecord(api: Record<string, unknown>): ExtractedRecord {
  const fields = (api?.fields ?? {}) as Record<string, unknown>;
  const createdAt =
    typeof api?.createdAt === 'string'
      ? api.createdAt
      : api?.createdAt instanceof Date
        ? (api.createdAt as Date).toISOString()
        : new Date().toISOString();
  return {
    id: (api?.id as string) ?? '',
    account_id: (fields['account_id'] as string) ?? '',
    account_label: (fields['account_label'] as string) ?? '',
    source_email: {
      message_id: (fields['message_id'] as string) ?? (api?.rawEmailId as string) ?? '',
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
    status: ((api?.status as string) ?? 'needs-review') as ExtractedRecord['status'],
    date_received: (fields['date_received'] as string) ?? createdAt,
    supplier: (fields['supplier'] as string) ?? '',
    product_or_sku:
      (fields['product_or_sku'] as string | undefined) ??
      (fields['product_sku'] as string | undefined) ??
      '',
    quantity: (fields['quantity'] as number) ?? null,
    unit_price: (fields['unit_price'] as number) ?? null,
    total: (fields['total'] as number) ?? null,
    currency: (fields['currency'] as string) ?? '',
    delivery_type: (fields['delivery_type'] as ExtractedRecord['delivery_type']) ?? null,
    lead_time: (fields['lead_time'] as string) ?? '',
    payment_terms: (fields['payment_terms'] as string) ?? '',
    payment_method: (fields['payment_method'] as ExtractedRecord['payment_method']) ?? null,
    attachments: (fields['attachments'] as ExtractedRecord['attachments']) ?? [],
    confidence: ((api?.confidence ?? {}) as Record<string, number>),
  } as ExtractedRecord;
}

export async function listExtracted(
  filters: ExtractedFilters,
): Promise<PaginatedExtracted> {
  const { data, meta } = await request<unknown[]>(
    `/inbox/extracted?${buildQuery(filters)}`,
  );
  const rows = Array.isArray(data) ? data : [];
  return {
    records: rows.map((r) => flattenApiRecord(r as Record<string, unknown>)),
    total: meta?.total ?? rows.length,
    page: meta?.page ?? filters.page ?? 1,
    limit: meta?.limit ?? filters.limit ?? 50,
  };
}

export async function getExtractedById(id: string): Promise<ExtractedRecord> {
  const { data } = await request<{
    record: Record<string, unknown>;
    sourceEmail: Record<string, unknown> | null;
    editHistory: unknown[];
  }>(`/inbox/extracted/${id}`);
  const base = flattenApiRecord(data?.record ?? {});
  if (data?.sourceEmail) {
    return {
      ...base,
      source_email: {
        message_id: (data.sourceEmail['id'] as string) ?? base.source_email.message_id,
        subject: (data.sourceEmail['subject'] as string) ?? '',
        from: (data.sourceEmail['fromEmail'] as string) ?? '',
        to: base.source_email.to,
        received_at:
          (data.sourceEmail['receivedAt'] as string) ?? base.source_email.received_at,
        body_html: null,
        body_text: (data.sourceEmail['bodyPreview'] as string) ?? null,
      },
      attachments: (data.sourceEmail['attachments'] as ExtractedRecord['attachments']) ?? base.attachments,
    };
  }
  return base;
}

export async function updateExtracted(
  id: string,
  patch: Partial<ExtractedRecord>,
): Promise<ExtractedRecord> {
  const { data } = await request<{ fields: Partial<ExtractedRecord> }>(
    `/inbox/extracted/${id}/fields`,
    {
      method: 'PATCH',
      body: JSON.stringify({ patch }),
    },
  );
  const current = await getExtractedById(id);
  return { ...current, ...data.fields } as ExtractedRecord;
}

export async function bulkAction(
  ids: string[],
  action: BulkAction,
): Promise<{ updated: number }> {
  const { data } = await request<{ updated: number }>(`/inbox/extracted/bulk`, {
    method: 'POST',
    body: JSON.stringify({ recordIds: ids, action }),
  });
  return data ?? { updated: 0 };
}
