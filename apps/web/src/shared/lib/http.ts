/**
 * Shared HTTP client for the web app.
 *
 * Single source of truth for the seven hand-rolled `call` / `request` helpers
 * scattered across `features/<feature>/api/client.ts`. Wraps `fetch` with:
 *   - API base resolution (env / dev :3000 / Caddy `/api`)
 *   - Bearer token from `localStorage`
 *   - Workspace cookie → `X-Workspace-Id`
 *   - JSON request body auto-stringification
 *   - Canonical envelope parsing  `{ success, data, meta, error }`
 *   - Typed error class with HTTP status + raw payload preserved
 *
 * Side-effect free at import time — safe for tree-shaking.
 *
 * Migration guide: see `./HTTP_MIGRATION.md`.
 */

// ─── Types ─────────────────────────────────────────────────────────

export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  meta?: { total?: number; page?: number; limit?: number };
  error?: { code: string; message: string };
}

export interface HttpOptions extends Omit<RequestInit, 'body'> {
  /** Request body — auto `JSON.stringify`'d when it's a plain object. */
  body?: unknown;
  /** Skip the `/api` prefix — caller passes an absolute path. Defaults to false. */
  raw?: boolean;
  /** Skip envelope unwrapping — return the raw parsed JSON. Defaults to false. */
  skipEnvelope?: boolean;
}

// ─── Errors ────────────────────────────────────────────────────────

/**
 * Thrown by `http()` for every non-success response (HTTP error or
 * `{ success: false }` envelope). Preserves the original status + raw
 * payload so callers can branch on `code` / inspect `raw` without
 * re-fetching.
 */
export class ApiError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
    public readonly raw?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

// ─── Internals ─────────────────────────────────────────────────────

const WORKSPACE_COOKIE = 'promptlab_workspace_id';
const ACCESS_TOKEN_KEY = 'promptlab_access_token';

/**
 * Resolve the API base URL.
 *
 *  - `NEXT_PUBLIC_API_BASE_URL` wins when set.
 *  - Page on :3000 (Next direct, no Caddy) → `http://<hostname>:4000/api`.
 *  - Otherwise → relative `/api` (Caddy proxies to the api container).
 */
function resolveApiBase(): string {
  const fromEnv = process.env.NEXT_PUBLIC_API_BASE_URL;
  if (fromEnv) return fromEnv;
  if (typeof window !== 'undefined' && window.location.port === '3000') {
    return `${window.location.protocol}//${window.location.hostname}:4000/api`;
  }
  return '/api';
}

function readAccessToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(ACCESS_TOKEN_KEY);
  } catch {
    return null;
  }
}

function readWorkspaceCookie(): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(
    new RegExp(`(?:^|;\\s*)${WORKSPACE_COOKIE}=([^;]+)`),
  );
  const value = match?.[1];
  return value ? decodeURIComponent(value) : null;
}

/**
 * Decide whether `body` is something fetch already knows how to send raw,
 * or a plain object we should `JSON.stringify`.
 */
function isAlreadyEncodedBody(body: unknown): body is BodyInit {
  if (typeof body === 'string') return true;
  if (typeof FormData !== 'undefined' && body instanceof FormData) return true;
  if (typeof URLSearchParams !== 'undefined' && body instanceof URLSearchParams) return true;
  if (typeof Blob !== 'undefined' && body instanceof Blob) return true;
  if (typeof ArrayBuffer !== 'undefined' && body instanceof ArrayBuffer) return true;
  if (
    typeof ReadableStream !== 'undefined' &&
    body instanceof ReadableStream
  ) {
    return true;
  }
  return false;
}

function buildHeaders(
  caller: HeadersInit | undefined,
  hasJsonBody: boolean,
): Headers {
  const headers = new Headers(caller);
  if (hasJsonBody && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }
  const token = readAccessToken();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const workspace = readWorkspaceCookie();
  if (workspace && !headers.has('X-Workspace-Id')) {
    headers.set('X-Workspace-Id', workspace);
  }
  return headers;
}

function buildUrl(path: string, raw: boolean): string {
  if (raw) return path;
  if (/^https?:\/\//i.test(path)) return path;
  const base = resolveApiBase();
  // Avoid double slash if caller passes a path that doesn't start with `/`.
  if (path.startsWith('/')) return `${base}${path}`;
  return `${base}/${path}`;
}

// ─── Public API ────────────────────────────────────────────────────

/**
 * Issue a typed HTTP request against the PromptLab API.
 *
 * Returns `{ data, meta }` on success. Throws `ApiError` on failure.
 *
 * @example
 * ```ts
 * const { data } = await http<User>('/me');
 * const { data, meta } = await http<Row[]>('/inbox/extracted?page=1');
 * await http<void>('/auth/signout', { method: 'POST' });
 * ```
 */
export async function http<T>(
  path: string,
  options: HttpOptions = {},
): Promise<{ data: T; meta?: ApiEnvelope<T>['meta'] }> {
  const { body, raw = false, skipEnvelope = false, headers: callerHeaders, ...rest } = options;

  const hasJsonBody =
    body !== undefined && body !== null && !isAlreadyEncodedBody(body);

  const init: RequestInit = {
    credentials: 'include',
    ...rest,
    headers: buildHeaders(callerHeaders, hasJsonBody),
  };

  if (body !== undefined && body !== null) {
    init.body = isAlreadyEncodedBody(body) ? body : JSON.stringify(body);
  }

  let res: Response;
  try {
    res = await fetch(buildUrl(path, raw), init);
  } catch (cause) {
    throw new ApiError(
      'NETWORK_ERROR',
      cause instanceof Error ? cause.message : 'Network request failed',
      0,
      cause,
    );
  }

  // Some endpoints return 204 No Content. Treat the body as `null`.
  let parsed: unknown = null;
  if (res.status !== 204) {
    const text = await res.text();
    if (text.length > 0) {
      try {
        parsed = JSON.parse(text);
      } catch {
        if (!res.ok) {
          throw new ApiError(
            `HTTP_${res.status}`,
            res.statusText || `Request failed (HTTP ${res.status})`,
            res.status,
            text,
          );
        }
        throw new ApiError(
          'INVALID_JSON',
          `Invalid JSON from server (HTTP ${res.status})`,
          res.status,
          text,
        );
      }
    }
  }

  if (skipEnvelope) {
    if (!res.ok) {
      throw new ApiError(
        `HTTP_${res.status}`,
        res.statusText || `Request failed (HTTP ${res.status})`,
        res.status,
        parsed,
      );
    }
    return { data: parsed as T };
  }

  const envelope = parsed as Partial<ApiEnvelope<T>> | null;

  // `{ success: false, error: { code, message } }` — envelope error path.
  if (envelope && envelope.success === false) {
    const err = envelope.error;
    throw new ApiError(
      err?.code ?? 'UNKNOWN_ERROR',
      err?.message ?? `Request failed (HTTP ${res.status})`,
      res.status,
      envelope,
    );
  }

  // Non-2xx with a body that isn't the canonical envelope (e.g. NestJS
  // `HttpException` raw body, gateway error). Surface as a generic HTTP error.
  if (!res.ok) {
    throw new ApiError(
      `HTTP_${res.status}`,
      res.statusText || `Request failed (HTTP ${res.status})`,
      res.status,
      parsed,
    );
  }

  // Happy path: `{ success: true, data, meta? }`.
  if (envelope && envelope.success === true) {
    return { data: envelope.data as T, meta: envelope.meta };
  }

  // 2xx with no envelope wrapper — trust the body as `T`. Endpoints that
  // haven't migrated to the envelope yet land here.
  return { data: parsed as T };
}

/**
 * Convenience namespace for the common verbs. Each method is just `http`
 * with `method` pre-set — use it directly when the call site is noisy.
 *
 * @example
 * ```ts
 * const { data } = await api.get<User>('/me');
 * await api.post<void>('/auth/signout');
 * await api.patch<Row>(`/rows/${id}`, { body: patch });
 * ```
 */
export const api = {
  get: <T>(path: string, opts?: HttpOptions) =>
    http<T>(path, { ...opts, method: 'GET' }),
  post: <T>(path: string, opts?: HttpOptions) =>
    http<T>(path, { ...opts, method: 'POST' }),
  patch: <T>(path: string, opts?: HttpOptions) =>
    http<T>(path, { ...opts, method: 'PATCH' }),
  delete: <T>(path: string, opts?: HttpOptions) =>
    http<T>(path, { ...opts, method: 'DELETE' }),
} as const;
