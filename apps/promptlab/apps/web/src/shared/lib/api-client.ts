/**
 * Typed fetch wrapper for the PromptLab backend API.
 *
 * Wraps every response in the standard `ApiResponse<T>` envelope:
 *   { success, data?, error?, meta? }
 *
 * Real authentication (JWT cookie / Authorization header) is layered on by
 * later tasks. For now, this stub:
 *  - reads `NEXT_PUBLIC_API_URL` for the base
 *  - sends credentials by default (cookie-based session ready)
 *  - never throws — always returns `ApiResponse<T>` so callers can branch
 */

export interface ApiMeta {
  total: number;
  page: number;
  limit: number;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  meta?: ApiMeta;
}

export interface ApiClientOptions {
  baseUrl?: string;
  headers?: Record<string, string>;
  /** Caller-provided AbortSignal for cancellation. */
  signal?: AbortSignal;
}

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface RequestOptions extends ApiClientOptions {
  body?: unknown;
  /** Raw query params. Values are stringified. */
  query?: Record<string, string | number | boolean | undefined | null>;
}

const DEFAULT_BASE =
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000/api';

function buildUrl(base: string, path: string, query?: RequestOptions['query']): string {
  const url = new URL(path.startsWith('http') ? path : `${base.replace(/\/$/, '')}/${path.replace(/^\//, '')}`);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null) continue;
      url.searchParams.set(key, String(value));
    }
  }
  return url.toString();
}

async function request<T>(
  method: HttpMethod,
  path: string,
  opts: RequestOptions = {},
): Promise<ApiResponse<T>> {
  const { baseUrl = DEFAULT_BASE, headers = {}, body, query, signal } = opts;

  try {
    const res = await fetch(buildUrl(baseUrl, path, query), {
      method,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });

    const text = await res.text();
    const parsed = text ? (JSON.parse(text) as unknown) : null;

    // Backend may already return ApiResponse envelope.
    if (parsed && typeof parsed === 'object' && 'success' in parsed) {
      return parsed as ApiResponse<T>;
    }

    if (!res.ok) {
      const errorMessage =
        parsed && typeof parsed === 'object' && 'error' in parsed
          ? String((parsed as { error: unknown }).error)
          : res.statusText || 'Request failed';
      return { success: false, error: errorMessage };
    }

    return { success: true, data: parsed as T };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { success: false, error: 'Request cancelled' };
    }
    const message = err instanceof Error ? err.message : 'Network error';
    return { success: false, error: message };
  }
}

export const apiClient = {
  get: <T>(path: string, opts?: RequestOptions) => request<T>('GET', path, opts),
  post: <T>(path: string, body?: unknown, opts?: RequestOptions) =>
    request<T>('POST', path, { ...opts, body }),
  put: <T>(path: string, body?: unknown, opts?: RequestOptions) =>
    request<T>('PUT', path, { ...opts, body }),
  patch: <T>(path: string, body?: unknown, opts?: RequestOptions) =>
    request<T>('PATCH', path, { ...opts, body }),
  delete: <T>(path: string, opts?: RequestOptions) => request<T>('DELETE', path, opts),
};
