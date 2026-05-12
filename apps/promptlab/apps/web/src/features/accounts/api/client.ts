/**
 * Accounts (mailbox) API client (TASK-063).
 *
 * Wraps `/v1/accounts/*` endpoints. Mock mode is on by default (see
 * `NEXT_PUBLIC_USE_MOCK_ACCOUNTS`) so the integrations UI is reviewable
 * before the connector service ships.
 */
import type { ApiResponse } from '@promptlab/types';
import type {
  EmailAccount,
  ImapConnectInput,
  OAuthConnectInput,
  SyncEvent,
} from '../types';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? '/api';
const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK_ACCOUNTS !== 'false';

function mockAccounts(): EmailAccount[] {
  const now = new Date().toISOString();
  const twoMinsAgo = new Date(Date.now() - 2 * 60 * 1000).toISOString();
  return [
    {
      id: 'acc_001',
      workspace_id: 'ws_demo',
      provider: 'gmail',
      email: 'ops@acme.com',
      display_name: 'ACME Operations',
      status: 'active',
      backfill_window: 90,
      last_sync_at: twoMinsAgo,
      last_sync_cursor: 'cursor_xyz',
      scopes: [
        'https://www.googleapis.com/auth/gmail.readonly',
        'https://www.googleapis.com/auth/userinfo.email',
      ],
      error_message: null,
      reauth_required: false,
      created_at: now,
    },
  ];
}

function mockSyncEvents(accountId: string): SyncEvent[] {
  const now = Date.now();
  return Array.from({ length: 5 }).map((_, i) => ({
    id: `evt_${accountId}_${i}`,
    account_id: accountId,
    started_at: new Date(now - i * 6 * 60 * 60 * 1000).toISOString(),
    finished_at: new Date(now - i * 6 * 60 * 60 * 1000 + 45_000).toISOString(),
    messages_fetched: 124 - i * 12,
    messages_parsed: 118 - i * 12,
    status: i === 3 ? 'failed' : 'success',
    error_message: i === 3 ? 'IMAP timeout after 30s — retried OK' : null,
  }));
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) },
    ...init,
  });
  if (!res.ok) {
    throw new Error(`Accounts API ${path} failed: ${res.status} ${res.statusText}`);
  }
  const json = (await res.json()) as ApiResponse<T>;
  if (!json.success) {
    throw new Error(json.error.message ?? 'Accounts request failed');
  }
  return json.data;
}

export async function listAccounts(): Promise<EmailAccount[]> {
  if (USE_MOCK) {
    return mockAccounts();
  }
  return request<EmailAccount[]>(`/v1/accounts`);
}

export async function getAccount(id: string): Promise<EmailAccount> {
  if (USE_MOCK) {
    const found = mockAccounts().find((a) => a.id === id);
    if (!found) throw new Error(`Account ${id} not found`);
    return found;
  }
  return request<EmailAccount>(`/v1/accounts/${id}`);
}

export async function listSyncEvents(accountId: string): Promise<SyncEvent[]> {
  if (USE_MOCK) {
    return mockSyncEvents(accountId);
  }
  return request<SyncEvent[]>(`/v1/accounts/${accountId}/sync-events`);
}

export async function connectOAuth(
  input: OAuthConnectInput,
): Promise<{ authorize_url: string }> {
  if (USE_MOCK) {
    return {
      authorize_url: `/settings/integrations?mock_oauth=${input.provider}&backfill=${input.backfill_window}`,
    };
  }
  return request<{ authorize_url: string }>(`/v1/accounts/oauth/start`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function connectImap(input: ImapConnectInput): Promise<EmailAccount> {
  if (USE_MOCK) {
    return {
      id: `acc_${Date.now()}`,
      workspace_id: 'ws_demo',
      provider: 'imap',
      email: input.email,
      display_name: null,
      status: 'connecting',
      backfill_window: input.backfill_window,
      last_sync_at: null,
      last_sync_cursor: null,
      scopes: ['imap.readonly'],
      error_message: null,
      reauth_required: false,
      created_at: new Date().toISOString(),
    };
  }
  return request<EmailAccount>(`/v1/accounts/imap`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function pauseAccount(id: string): Promise<EmailAccount> {
  if (USE_MOCK) {
    return { ...(await getAccount(id)), status: 'paused' };
  }
  return request<EmailAccount>(`/v1/accounts/${id}/pause`, { method: 'POST' });
}

export async function resumeAccount(id: string): Promise<EmailAccount> {
  if (USE_MOCK) {
    return { ...(await getAccount(id)), status: 'active' };
  }
  return request<EmailAccount>(`/v1/accounts/${id}/resume`, { method: 'POST' });
}

export async function reauthAccount(
  id: string,
): Promise<{ authorize_url: string }> {
  if (USE_MOCK) {
    return { authorize_url: `/settings/integrations/${id}?mock_reauth=1` };
  }
  return request<{ authorize_url: string }>(`/v1/accounts/${id}/reauth`, {
    method: 'POST',
  });
}
