'use client';

/**
 * Client-side access-token store.
 *
 * The backend issues short-lived access JWTs (15min) + opaque refresh
 * tokens (30d). The API reads `Authorization: Bearer <jwt>` on every
 * request, so the web app must persist the JWT between page loads.
 *
 * **Remember Me semantics:**
 *  - `rememberMe: true`  → tokens persist in `localStorage` (survive browser
 *    restart); cookie Max-Age = 30 days mirroring refresh-token lifetime.
 *  - `rememberMe: false` → tokens go to `sessionStorage` (cleared on tab
 *    close); cookie omits Max-Age so it becomes a session cookie.
 *
 * Reads check `localStorage` first, then `sessionStorage`, so callers
 * don't need to know which mode is active.
 *
 * Tokens are written by:
 *  - SigninForm        (password sign-in success — passes rememberMe)
 *  - /oauth-success    (Google OAuth redirect — defaults to rememberMe=true)
 *  - useTotpChallenge  (after 2FA completes — inherits prior preference)
 *
 * Tokens are cleared by `useSignout` and on `401` from the API.
 */

const ACCESS_KEY = 'promptlab_access_token';
const REFRESH_KEY = 'promptlab_refresh_token';
const REMEMBER_KEY = 'promptlab_remember_me';
const ONBOARDED_KEY = 'promptlab_onboarded';
const COOKIE_NAME = 'promptlab_access_token';
const WORKSPACE_COOKIE = 'promptlab_workspace_id';
const COOKIE_MAX_AGE_PERSISTENT_SECONDS = 30 * 24 * 60 * 60; // 30 days

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

export interface SetTokensOptions {
  /** When false, tokens are scoped to the tab session and cleared on close. */
  rememberMe?: boolean;
}

function isBrowser(): boolean {
  return typeof window !== 'undefined';
}

function setCookie(value: string, persistent: boolean): void {
  if (!isBrowser()) return;
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  const maxAge = persistent
    ? `; Max-Age=${COOKIE_MAX_AGE_PERSISTENT_SECONDS}`
    : ''; // session cookie — cleared on browser close
  document.cookie = `${COOKIE_NAME}=${encodeURIComponent(value)}; Path=/${maxAge}; SameSite=Lax${secure}`;
}

function clearCookie(name: string): void {
  if (!isBrowser()) return;
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${name}=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
}

export function setTokens(tokens: TokenPair, options: SetTokensOptions = {}): void {
  if (!isBrowser()) return;
  const rememberMe = options.rememberMe !== false; // default: persistent
  const storage = rememberMe ? window.localStorage : window.sessionStorage;
  const otherStorage = rememberMe ? window.sessionStorage : window.localStorage;
  try {
    storage.setItem(ACCESS_KEY, tokens.accessToken);
    storage.setItem(REFRESH_KEY, tokens.refreshToken);
    storage.setItem(REMEMBER_KEY, rememberMe ? '1' : '0');
    // Avoid leaking the previous-mode tokens.
    otherStorage.removeItem(ACCESS_KEY);
    otherStorage.removeItem(REFRESH_KEY);
    otherStorage.removeItem(REMEMBER_KEY);
  } catch {
    // private-browsing fallback: cookie still holds the access token
  }
  setCookie(tokens.accessToken, rememberMe);
  // Issuing new tokens means "the signed-in user has changed (or refreshed)".
  // Invalidate the workspace cookie so the dashboard layout re-seeds it from
  // the new user's `/api/workspaces` list. Without this, switching from one
  // user to another (or signing in via Google after a previous session) sends
  // X-Workspace-Id from the OLD user → API ownership check 403s.
  clearCookie(WORKSPACE_COOKIE);
}

function readFromAnyStorage(key: string): string | null {
  if (!isBrowser()) return null;
  try {
    return window.localStorage.getItem(key) ?? window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

/**
 * Read a cookie value by name. Used as a fall-back source for the access
 * token when localStorage/sessionStorage have been cleared (e.g. user
 * opened the app in a new browser profile, or the storage was wiped by
 * the browser). The cookie is non-HttpOnly precisely so JS can rehydrate
 * the in-memory store from it.
 */
function readCookie(name: string): string | null {
  if (!isBrowser() || typeof document === 'undefined') return null;
  const match = document.cookie.match(
    new RegExp(`(?:^|;\\s*)${name}=([^;]+)`),
  );
  const value = match?.[1];
  return value ? decodeURIComponent(value) : null;
}

export function getAccessToken(): string | null {
  // 1. Hot path: localStorage / sessionStorage.
  const stored = readFromAnyStorage(ACCESS_KEY);
  if (stored) return stored;
  // 2. Fall back to the cookie that the middleware reads. Keeps the
  //    JS client in sync with the server-side gate when storage was
  //    cleared but the cookie survives (cross-tab, new profile, etc.).
  return readCookie(COOKIE_NAME);
}

export function getRefreshToken(): string | null {
  return readFromAnyStorage(REFRESH_KEY);
}

export function clearTokens(): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.removeItem(ACCESS_KEY);
    window.localStorage.removeItem(REFRESH_KEY);
    window.localStorage.removeItem(REMEMBER_KEY);
    window.localStorage.removeItem(ONBOARDED_KEY);
    window.sessionStorage.removeItem(ACCESS_KEY);
    window.sessionStorage.removeItem(REFRESH_KEY);
    window.sessionStorage.removeItem(REMEMBER_KEY);
  } catch {
    // ignore
  }
  clearCookie(COOKIE_NAME);
  clearCookie(WORKSPACE_COOKIE);
}
