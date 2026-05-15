# `shared/lib/http.ts` — Migration Guide

A single shared `fetch` wrapper that replaces the seven hand-rolled
`call<T>()` / `request<T>()` helpers currently duplicated across
`features/<feature>/api/client.ts`.

## What the helper does

- Resolves the API base URL the same way every feature client does today:
  - `NEXT_PUBLIC_API_BASE_URL` env wins.
  - Page on `:3000` (Next dev, no Caddy) → `http://<hostname>:4000/api`.
  - Otherwise → relative `/api` (Caddy proxies to the api container).
- Reads `promptlab_access_token` from `localStorage` and sets
  `Authorization: Bearer <token>`.
- Reads the `promptlab_workspace_id` cookie and sets `X-Workspace-Id`.
- Sets `Content-Type: application/json` automatically when the body is a
  plain object (not `FormData`, `URLSearchParams`, `Blob`, `ArrayBuffer`,
  `ReadableStream`, or `string`).
- Sets `credentials: 'include'` so refresh-token cookies flow.
- Auto `JSON.stringify`'s plain-object bodies; leaves
  `FormData`/`URLSearchParams`/`Blob`/`ArrayBuffer`/`ReadableStream`/string
  bodies alone.
- Parses the canonical envelope:
  - `{ success: true,  data, meta? }` → `{ data, meta }`.
  - `{ success: false, error: { code, message } }` → throws `ApiError`.
  - Non-2xx without envelope (e.g. raw Nest exception body) → throws
    `ApiError('HTTP_<status>', statusText, status, raw)`.
- Returns `{ data, meta }` so paginated endpoints (`inbox/extracted`) work
  without any extra plumbing.
- Side-effect free at import time — tree-shakeable.

### Public surface

```ts
import { http, api, ApiError } from '@/shared/lib/http';

// Verb namespace
const { data } = await api.get<User>('/me');
await api.post<void>('/auth/signout');
const { data, meta } = await api.get<Row[]>(`/inbox/extracted?page=1`);

// Direct call (for non-GET/POST/PATCH/DELETE or extra options)
await http<void>('/exports', { method: 'POST', body: { format: 'csv' } });

// Skip envelope unwrapping (rare — third-party endpoints)
const { data } = await http<RawShape>('/webhook', { skipEnvelope: true });

// Error handling
try {
  await api.get('/me');
} catch (err) {
  if (err instanceof ApiError) {
    if (err.code === 'UNAUTHENTICATED') redirectToSignin();
    else if (err.status === 0) showOfflineToast();
    else showError(err.message);
  }
}
```

## BEFORE / AFTER — `dashboard/api/client.ts`

The dashboard client is the smallest of the seven (~95 LOC) and is the
recommended first migration. It only calls one endpoint (`GET
/dashboard/summary`) and has no payload validation, no envelope adapter,
no mock branch on the success path.

### BEFORE (~95 LOC, hand-rolled `fetch`)

```ts
import type { ApiResponse } from '@promptlab/types';
import type { DashboardSummary } from '../types';
import { getWorkspacePlan } from '@/features/billing/api/client';

function resolveApiBase(): string {
  const fromEnv = process.env.NEXT_PUBLIC_API_BASE_URL;
  if (fromEnv) return fromEnv;
  if (typeof window !== 'undefined' && window.location.port === '3000') {
    return `${window.location.protocol}//${window.location.hostname}:4000/api`;
  }
  return '/api';
}

async function buildFreshSummary(): Promise<DashboardSummary> {
  // ...trial-aware empty fallback (unchanged)
}

export async function getDashboardSummary(): Promise<DashboardSummary> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (typeof window !== 'undefined') {
    try {
      const token = window.localStorage.getItem('promptlab_access_token');
      if (token) headers['Authorization'] = `Bearer ${token}`;
    } catch {
      // localStorage unavailable
    }
    const wsMatch =
      typeof document !== 'undefined'
        ? document.cookie.match(/(?:^|;\s*)promptlab_workspace_id=([^;]+)/)
        : null;
    const ws = wsMatch?.[1];
    if (ws) headers['X-Workspace-Id'] = decodeURIComponent(ws);
  }
  try {
    const res = await fetch(`${resolveApiBase()}/dashboard/summary`, {
      credentials: 'include',
      headers,
    });
    if (!res.ok) return buildFreshSummary();
    const json = (await res.json()) as ApiResponse<DashboardSummary>;
    if (!json.success) return buildFreshSummary();
    return json.data;
  } catch {
    return buildFreshSummary();
  }
}
```

### AFTER (~25 LOC, shared helper)

```ts
import type { DashboardSummary } from '../types';
import { api, ApiError } from '@/shared/lib/http';
import { getWorkspacePlan } from '@/features/billing/api/client';

async function buildFreshSummary(): Promise<DashboardSummary> {
  // ...trial-aware empty fallback (unchanged)
}

export async function getDashboardSummary(): Promise<DashboardSummary> {
  try {
    const { data } = await api.get<DashboardSummary>('/dashboard/summary');
    return data;
  } catch (err) {
    // Any HTTP error / envelope error / network error → graceful empty state.
    if (err instanceof ApiError) return buildFreshSummary();
    throw err;
  }
}
```

Wins:
- `resolveApiBase`, header building, envelope parsing, JSON decoding all
  collapse into one `api.get` call.
- Same observable behavior (graceful fallback on any failure).
- Auth + workspace headers are no longer hand-wired in this file.

## Recommended migration order

Migrate one client per PR. Order from smallest blast radius to largest so
early PRs are easy to review and shake out bugs in the helper itself.

1. **`dashboard/api/client.ts`** — smallest. One endpoint, no schema
   validation, no mock branch on success. Lowest risk.
2. **`exports/api/client.ts`** — three endpoints, a camelCase adapter,
   a mock store. The adapter stays; only `request()` gets swapped.
3. **`billing/api/client.ts`** — four endpoints plus the `normalizePlan`
   adapter. Same shape as `exports`.
4. **`inbox/api/client.ts`** — paginated responses. Drives the
   `{ data, meta }` return shape; verify `meta.total` flows through.
5. **`accounts/api/client.ts`** — large mock store, OAuth round-trip,
   multiple `adaptApiAccount` call sites. Mock branches stay; only the
   real-path `request()` gets swapped.
6. **`workspace/api/client.ts`** — has SSR fallback behavior (returns
   `MOCK_WORKSPACE` instead of throwing when window is undefined). Keep
   that wrapper in this feature client; just delegate the real fetch
   to `http()`.
7. **`auth/api/client.ts`** — last. The richest error contract (tolerates
   the Nest "flat error" shape). Migrate after the helper has been
   battle-tested elsewhere; the auth flow is the most user-visible.

Per-feature PR template:
1. Replace local `resolveApiBase` / `call` / `request` with `http` / `api`.
2. Keep all `adapt*` / `flatten*` / mock-store functions in the feature
   client — they're feature-specific.
3. Map the local error class (`AuthClientError`, `WorkspaceApiError`,
   `Error('… failed: 404 …')`) onto `ApiError`. Most call sites only
   read `.message`, so a thin wrapper or direct re-throw is fine.
4. Delete the local `WS_COOKIE` / `readWorkspaceCookie` / header-builder
   duplicates.

## Edge cases the helper does NOT cover yet

- **`FormData` uploads** — `body: FormData` is detected and passed through
  without `JSON.stringify`, but the helper does NOT strip the
  `Content-Type` header if the caller set one. For uploads, omit
  `Content-Type` so fetch can add the correct `multipart/form-data;
  boundary=...` itself.
- **Streaming responses** — the helper always reads the full body via
  `res.text()`. For SSE or large file downloads, call `fetch` directly.
- **Request cancellation via timeout** — pass an `AbortSignal` through
  `options.signal` (inherited from `RequestInit`); the helper itself does
  not impose a default timeout.
- **Refresh-token rotation on 401** — not yet handled. The current
  per-feature clients also don't do this; auth feature owns the
  rotation flow today. Wire it into `http` once the contract settles.
- **Non-envelope third-party endpoints** — supported via
  `skipEnvelope: true`; the helper returns the raw parsed JSON as `data`.
- **`PUT`** — use `http(path, { method: 'PUT', ... })`. Not added to the
  `api` namespace because no feature client currently uses PUT.
- **Mock mode (`NEXT_PUBLIC_USE_MOCK_*`)** — intentionally not part of
  the shared layer. Each feature owns its own mock fixtures; the helper
  only handles the real-network path.
- **Telemetry / metrics** — no hooks yet. Add a single
  `onError(ApiError)` callback in a later PR if we want to send
  failures to an observability sink.
