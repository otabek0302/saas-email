/**
 * Accounts (mailbox) API client (TASK-063).
 *
 * Wraps `/accounts/*` endpoints. Mock mode is on by default (see
 * `NEXT_PUBLIC_USE_MOCK_ACCOUNTS`) so the integrations UI is reviewable
 * before the connector service ships.
 */
import type { ApiResponse } from '@promptlab/types';
import type {
  BackfillWindow,
  EmailAccount,
  ImapConnectInput,
  OAuthConnectInput,
  SyncEvent,
} from '../types';

// TODO(API): the backend `/api/accounts` controller now scopes results by
// `X-Workspace-Id` + JWT membership (verified by curl 2026-05-13). The
// response shape is still camelCase and lacks several `EmailAccount`
// properties (`scopes`, `reauth_required`, `created_at`, `display_name`),
// so the UI may need to adapt or the controller will need to be extended
// before this is fully removed. Real path is the default; set
// `NEXT_PUBLIC_USE_MOCK_ACCOUNTS=true` to opt back into the in-browser
// mock store (useful for design-review without a running API).
const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK_ACCOUNTS === 'true';

function resolveApiBase(): string {
  const fromEnv = process.env.NEXT_PUBLIC_API_BASE_URL;
  if (fromEnv) return fromEnv;
  if (typeof window !== 'undefined' && window.location.port === '3000') {
    return `${window.location.protocol}//${window.location.hostname}:4000/api`;
  }
  return '/api';
}

/**
 * Mock account store.
 *
 * Stored on `globalThis` so it survives module re-evaluation under React
 * Fast Refresh / HMR. Also persisted to `sessionStorage` so it survives
 * the OAuth-redirect hard reload (`window.location.href = ...`) used by
 * the connect flow. Each call to `mockAccounts()` returns the SAME
 * accumulating array — that way `connectOAuth` / `connectImap` mocks can
 * append a new mailbox and the next `listAccounts()` call surfaces it.
 *
 * Without this, the original bug was: connect a Gmail mailbox → bounce
 * to `/integrations?mock_oauth=gmail` → fresh JS runtime →
 * mock list reset to the single seed account → user sees no change →
 * "I can't connect another mailbox".
 */
type MockStore = { accounts: EmailAccount[] };

// v2: dropped the hardcoded ACME seed account; sessionStorage entries
// keyed on v1 are ignored so previous sessions don't leak fake data.
const MOCK_STORE_KEY = '__promptlab_mock_accounts_v2';

function seedMockStore(): MockStore {
  // Empty by default — new accounts see an empty integrations list and the
  // "Connect a mailbox" empty state. Mailboxes only appear after the user
  // actually goes through the Connect flow (which appends to this store).
  return { accounts: [] };
}

function readFromSessionStorage(): MockStore | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(MOCK_STORE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MockStore;
    if (!parsed || !Array.isArray(parsed.accounts)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeToSessionStorage(store: MockStore): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(MOCK_STORE_KEY, JSON.stringify(store));
  } catch {
    // sessionStorage unavailable (private mode / quota) — fall through;
    // in-memory globalThis copy is still used.
  }
}

function getMockStore(): MockStore {
  const g = globalThis as unknown as {
    __promptlabMockAccounts?: MockStore;
  };
  if (!g.__promptlabMockAccounts) {
    g.__promptlabMockAccounts = readFromSessionStorage() ?? seedMockStore();
  }
  return g.__promptlabMockAccounts;
}

function mockAccounts(): EmailAccount[] {
  // Return a defensive copy so callers can't mutate the store directly.
  return getMockStore().accounts.map((a) => ({ ...a }));
}

function appendMockAccount(account: EmailAccount): EmailAccount {
  const store = getMockStore();
  store.accounts = [...store.accounts, account];
  writeToSessionStorage(store);
  return account;
}

function readSignedInEmail(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const token = window.localStorage.getItem('promptlab_access_token')
      ?? window.sessionStorage.getItem('promptlab_access_token');
    if (!token) return null;
    const payload = token.split('.')[1];
    if (!payload) return null;
    const json = JSON.parse(
      atob(payload.replace(/-/g, '+').replace(/_/g, '/')),
    ) as { email?: string };
    return typeof json.email === 'string' ? json.email : null;
  } catch {
    return null;
  }
}

function buildMockOAuthAccount(
  provider: 'gmail' | 'microsoft365',
  backfill: BackfillWindow,
): EmailAccount {
  const now = new Date().toISOString();
  const id = `acc_${provider}_${Date.now()}`;
  const existing = getMockStore().accounts.filter(
    (a) => a.provider === provider,
  ).length;
  const userEmail = readSignedInEmail();
  // Prefer the actually-signed-in user's email. The 2nd+ mailbox of the
  // same provider gets a numeric suffix prepended to the local part so the
  // list visually differentiates them (e.g. "alex+2@gmail.com").
  let email: string;
  if (userEmail) {
    if (existing === 0) {
      email = userEmail;
    } else {
      const [local = 'mailbox', domain = 'example.com'] = userEmail.split('@');
      email = `${local}+${existing + 1}@${domain}`;
    }
  } else {
    email = provider === 'gmail'
      ? `mailbox${existing > 0 ? `+${existing + 1}` : ''}@example.com`
      : `mailbox${existing > 0 ? `+${existing + 1}` : ''}@example.onmicrosoft.com`;
  }
  const displayName = provider === 'gmail' ? 'Gmail' : 'Microsoft 365';
  const scopes =
    provider === 'gmail'
      ? [
          'https://www.googleapis.com/auth/gmail.readonly',
          'https://www.googleapis.com/auth/userinfo.email',
        ]
      : ['Mail.Read', 'User.Read'];
  return {
    id,
    workspace_id: 'ws_demo',
    provider,
    email,
    display_name: displayName,
    status: 'active',
    backfill_window: backfill,
    last_sync_at: null,
    last_sync_cursor: null,
    scopes,
    error_message: null,
    reauth_required: false,
    created_at: now,
  };
}

// Sync history is keyed per-account. The store is populated by
// `appendMockSyncEvent` whenever a mailbox is connected, so the user
// sees a real entry on the account detail page right after Connect —
// not the previous 5 hardcoded fixtures (which falsely implied a real
// backfill had already run).
type SyncEventsByAccount = Record<string, SyncEvent[]>;
const SYNC_EVENTS_KEY = '__promptlab_mock_sync_events_v1';

function readSyncEventsFromSession(): SyncEventsByAccount | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(SYNC_EVENTS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as SyncEventsByAccount) : null;
  } catch {
    return null;
  }
}

function writeSyncEventsToSession(map: SyncEventsByAccount): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(SYNC_EVENTS_KEY, JSON.stringify(map));
  } catch {
    // ignore quota / private mode
  }
}

function getSyncEventsStore(): SyncEventsByAccount {
  const g = globalThis as unknown as { __promptlabSyncEvents?: SyncEventsByAccount };
  if (!g.__promptlabSyncEvents) {
    g.__promptlabSyncEvents = readSyncEventsFromSession() ?? {};
  }
  return g.__promptlabSyncEvents;
}

function appendMockSyncEvent(event: SyncEvent): void {
  const store = getSyncEventsStore();
  const list = store[event.account_id] ?? [];
  store[event.account_id] = [event, ...list];
  writeSyncEventsToSession(store);
}

function mockSyncEvents(accountId: string): SyncEvent[] {
  return (getSyncEventsStore()[accountId] ?? []).map((e) => ({ ...e }));
}

/** Used by the OAuth/IMAP mock paths to seed a "queued" sync entry. */
function seedQueuedSyncEvent(accountId: string): void {
  const now = new Date().toISOString();
  appendMockSyncEvent({
    id: `evt_${accountId}_${Date.now()}`,
    account_id: accountId,
    started_at: now,
    finished_at: now,
    messages_fetched: 0,
    messages_parsed: 0,
    status: 'success',
    error_message: null,
  });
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
    throw new Error(`Accounts API ${path} failed: ${res.status} ${res.statusText}`);
  }
  const json = (await res.json()) as ApiResponse<T>;
  if (!json.success) {
    throw new Error(json.error.message ?? 'Accounts request failed');
  }
  return json.data;
}

/**
 * Pre-seed a Gmail mailbox connection for users who signed up via Google
 * OAuth. The signup grants `openid email profile` only (no Gmail read
 * scope), so the connection is "claimed-but-not-syncing" until the user
 * goes back through the Connect flow to grant `gmail.readonly`. The
 * `reauth_required: true` flag surfaces a "Re-authorize for Gmail" CTA on
 * the account card.
 *
 * Idempotent: no-op if a Gmail account is already linked to the same
 * address.
 */
export function preconnectGmailForSignedInGoogleUser(email: string): void {
  if (!USE_MOCK) return;
  const trimmed = (email ?? '').trim().toLowerCase();
  if (!trimmed) return;
  const store = getMockStore();
  const already = store.accounts.find(
    (a) => a.provider === 'gmail' && a.email.toLowerCase() === trimmed,
  );
  if (already) return;
  const now = new Date().toISOString();
  const id = `acc_gmail_oauth_${Date.now()}`;
  appendMockAccount({
    id,
    workspace_id: 'ws_demo',
    provider: 'gmail',
    email: trimmed,
    display_name: 'Gmail',
    status: 'active',
    backfill_window: 90,
    last_sync_at: null,
    last_sync_cursor: null,
    scopes: ['https://www.googleapis.com/auth/userinfo.email'],
    error_message: null,
    // Re-authorize required to grant gmail.readonly before sync starts.
    reauth_required: true,
    created_at: now,
  });
  seedQueuedSyncEvent(id);
}

/**
 * Adapt the API's camelCase EmailAccountSummary into the web's snake_case
 * EmailAccount shape. Provides safe defaults for fields the API summary
 * doesn't return (display_name, scopes, error_message, reauth_required,
 * backfill_window). Without this the row UI shows "Never synced yet"
 * even after a successful backfill because last_sync_at is undefined.
 */
function adaptApiAccount(api: any): EmailAccount {
  return {
    id: api?.id ?? '',
    workspace_id: api?.workspaceId ?? api?.workspace_id ?? '',
    provider: api?.provider ?? 'gmail',
    email: api?.email ?? '',
    display_name: api?.displayName ?? api?.display_name ?? null,
    status: api?.status ?? 'active',
    backfill_window:
      api?.backfillWindowDays ?? api?.backfill_window ?? 30,
    last_sync_at:
      (typeof api?.lastSyncAt === 'string'
        ? api.lastSyncAt
        : api?.lastSyncAt instanceof Date
          ? api.lastSyncAt.toISOString()
          : api?.last_sync_at) ?? null,
    last_sync_cursor:
      api?.lastSyncCursor ?? api?.last_sync_cursor ?? null,
    scopes: api?.scopes ?? [],
    error_message: api?.errorMessage ?? api?.error_message ?? null,
    reauth_required:
      api?.reauthRequired ?? api?.reauth_required ?? false,
    created_at:
      (typeof api?.createdAt === 'string'
        ? api.createdAt
        : api?.createdAt instanceof Date
          ? api.createdAt.toISOString()
          : api?.created_at) ?? new Date().toISOString(),
  };
}

export async function listAccounts(): Promise<EmailAccount[]> {
  if (USE_MOCK) {
    return mockAccounts();
  }
  const rows = await request<unknown[]>(`/accounts`);
  return (Array.isArray(rows) ? rows : []).map(adaptApiAccount);
}

export async function getAccount(id: string): Promise<EmailAccount> {
  if (USE_MOCK) {
    const found = mockAccounts().find((a) => a.id === id);
    if (!found) throw new Error(`Account ${id} not found`);
    return found;
  }
  const row = await request<unknown>(`/accounts/${id}`);
  return adaptApiAccount(row);
}

export async function listSyncEvents(accountId: string): Promise<SyncEvent[]> {
  if (USE_MOCK) {
    return mockSyncEvents(accountId);
  }
  // TODO(API): the real connector controller exposes
  // `/accounts/:id/sync/history` (returns sync jobs), not `sync-events`.
  // The job shape differs from SyncEvent — leaving the legacy path here
  // and the mock fallback active until the UI is reshaped to consume
  // SyncJob records.
  return request<SyncEvent[]>(`/accounts/${accountId}/sync-events`);
}

export async function connectOAuth(
  input: OAuthConnectInput,
): Promise<{ authorize_url: string }> {
  if (USE_MOCK) {
    // Simulate the OAuth round-trip: append a new account to the mock
    // store and bounce the browser back to /integrations. The
    // integrations page re-fetches `listAccounts` on mount and the new
    // mailbox shows up. Without this append the user would see "nothing
    // happened" — which was the original multi-mailbox bug.
    const account = buildMockOAuthAccount(input.provider, input.backfill_window);
    appendMockAccount(account);
    seedQueuedSyncEvent(account.id);
    return {
      authorize_url: `/integrations?mock_oauth=${input.provider}&backfill=${input.backfill_window}&acc=${account.id}`,
    };
  }
  // Real backend: per-provider endpoints with a different body shape.
  //   POST /api/accounts/gmail/connect       (body { workspaceId, backfillWindowDays, redirectUri })
  //   POST /api/accounts/microsoft365/connect (same shape)
  //   → { authorizationUrl, state }   (camelCase from Nest)
  const workspaceId = readWorkspaceCookie();
  if (!workspaceId) {
    throw new Error('Workspace not yet loaded — please refresh and try again');
  }
  const origin =
    typeof window !== 'undefined'
      ? `${window.location.protocol}//${window.location.hostname}:4000`
      : '';
  const redirectUri = `${origin}/api/accounts/${input.provider}/callback`;
  const body = {
    workspaceId,
    backfillWindowDays: input.backfill_window,
    redirectUri,
  };
  const real = await request<{ authorizationUrl: string; state: string }>(
    `/accounts/${input.provider}/connect`,
    { method: 'POST', body: JSON.stringify(body) },
  );
  // Normalize to the snake_case envelope every call site expects.
  return { authorize_url: real.authorizationUrl };
}

export async function connectImap(input: ImapConnectInput): Promise<EmailAccount> {
  if (USE_MOCK) {
    const account: EmailAccount = {
      id: `acc_imap_${Date.now()}`,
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
    appendMockAccount(account);
    seedQueuedSyncEvent(account.id);
    return account;
  }
  // TODO(API): the real connector controller exposes `/accounts/imap/connect`
  // (with body { workspaceId, email, backfillWindowDays, credentials: {…} }).
  // Leaving the simpler `/accounts/imap` path until the request body shape
  // is reconciled.
  return request<EmailAccount>(`/accounts/imap`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

function updateMockAccount(
  id: string,
  patch: Partial<EmailAccount>,
): EmailAccount {
  const store = getMockStore();
  const idx = store.accounts.findIndex((a) => a.id === id);
  const current = idx === -1 ? undefined : store.accounts[idx];
  if (!current) throw new Error(`Account ${id} not found`);
  const next: EmailAccount = { ...current, ...patch };
  store.accounts = [
    ...store.accounts.slice(0, idx),
    next,
    ...store.accounts.slice(idx + 1),
  ];
  writeToSessionStorage(store);
  return next;
}

export async function pauseAccount(id: string): Promise<EmailAccount> {
  if (USE_MOCK) {
    return updateMockAccount(id, { status: 'paused' });
  }
  return request<EmailAccount>(`/accounts/${id}/pause`, { method: 'POST' });
}

export async function resumeAccount(id: string): Promise<EmailAccount> {
  if (USE_MOCK) {
    return updateMockAccount(id, { status: 'active' });
  }
  return request<EmailAccount>(`/accounts/${id}/resume`, { method: 'POST' });
}

export async function reauthAccount(
  id: string,
): Promise<{ authorize_url: string }> {
  if (USE_MOCK) {
    return { authorize_url: `/integrations/${id}?mock_reauth=1` };
  }
  return request<{ authorize_url: string }>(`/accounts/${id}/reauth`, {
    method: 'POST',
  });
}

export interface ApiSyncJob {
  id: string;
  accountId: string;
  type: 'backfill' | 'incremental';
  status: 'pending' | 'running' | 'paused' | 'completed' | 'failed';
  processed: number;
  total: number | null;
  errorCount: number;
}

export async function getLatestSyncJob(id: string): Promise<ApiSyncJob | null> {
  if (USE_MOCK) return null;
  try {
    const job = await request<ApiSyncJob | null>(`/accounts/${id}/sync`);
    return job ?? null;
  } catch {
    return null;
  }
}

export async function triggerSync(
  id: string,
  periodDays?: 30 | 90 | 180,
): Promise<{ jobId: string }> {
  if (USE_MOCK) {
    return { jobId: `mock-${Date.now()}` };
  }
  return request<{ jobId: string }>(`/accounts/${id}/sync/trigger`, {
    method: 'POST',
    body: JSON.stringify(periodDays ? { periodDays } : {}),
  });
}

export async function disconnectAccount(
  id: string,
): Promise<{ accountId: string; provider: string; email: string }> {
  if (USE_MOCK) {
    updateMockAccount(id, { status: 'deleted' });
    return { accountId: id, provider: 'gmail', email: '' };
  }
  return request<{ accountId: string; provider: string; email: string }>(
    `/accounts/${id}`,
    { method: 'DELETE' },
  );
}
