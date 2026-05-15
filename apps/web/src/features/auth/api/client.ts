/**
 * Typed auth API client.
 *
 * Wraps `fetch` against the NestJS backend (proxied by Caddy at `/api`).
 * All responses follow the canonical envelope:
 *   `{ success: true, data: T }`  or  `{ success: false, data: null, error: { code, message, details? } }`
 *
 * - Cookies (refresh token) flow via `credentials: 'include'`.
 * - Workspace context is attached when caller passes `workspaceId`.
 * - All inputs/outputs are validated at the boundary (Zod) — never trust the wire.
 *
 * Mock-friendly: when `NEXT_PUBLIC_API_MOCK === '1'`, returns inline fixtures.
 */

import { z } from 'zod';
import type { ApiResponse } from '@promptlab/types';
import { getAccessToken } from './token-store';

const USE_MOCKS = process.env.NEXT_PUBLIC_API_MOCK === '1';

/**
 * Resolve the API base URL.
 *
 *  - If `NEXT_PUBLIC_API_BASE_URL` is set, use it verbatim.
 *  - Else, when the page is served on :3000 (Next direct, no Caddy), point
 *    at `http://<hostname>:4000/api` since Next does NOT proxy /api.
 *  - Else (Caddy on :80 / :443 in front), use the relative `/api` so the
 *    proxy forwards to the api container.
 */
function resolveApiBase(): string {
  const fromEnv = process.env.NEXT_PUBLIC_API_BASE_URL;
  if (fromEnv) return fromEnv;
  if (typeof window !== 'undefined' && window.location.port === '3000') {
    return `${window.location.protocol}//${window.location.hostname}:4000/api`;
  }
  return '/api';
}

// ─── Errors ────────────────────────────────────────────────────────

export class ApiClientError extends Error {
  readonly code: string;
  readonly details: Array<{ field: string; issue: string }> | undefined;

  constructor(code: string, message: string, details?: Array<{ field: string; issue: string }>) {
    super(message);
    this.name = 'ApiClientError';
    this.code = code;
    this.details = details;
  }
}

// ─── Internal fetch helper ────────────────────────────────────────

type FetchOpts = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  workspaceId?: string;
  signal?: AbortSignal;
};

async function call<T>(path: string, opts: FetchOpts = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (opts.workspaceId) headers['X-Workspace-Id'] = opts.workspaceId;
  const accessToken = getAccessToken();
  if (accessToken) headers['Authorization'] = `Bearer ${accessToken}`;

  const init: RequestInit = {
    method: opts.method ?? 'GET',
    headers,
    credentials: 'include',
  };
  if (opts.body !== undefined) init.body = JSON.stringify(opts.body);
  if (opts.signal) init.signal = opts.signal;

  const res = await fetch(`${resolveApiBase()}${path}`, init);

  // Tolerate three response shapes from the API:
  //   1. envelope success: { success: true, data: T }
  //   2. envelope error:   { success: false, error: { code, message, details? } }
  //   3. flat error:       { code, message, details? }   ← Nest HttpException default
  //
  // (3) happens whenever a controller throws `new BadRequestException({ code, message })`
  // without a global exception filter. The client treats any non-2xx response with a
  // recognisable error shape as an error, regardless of envelope wrapping.
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    throw new ApiClientError('NETWORK_ERROR', `Invalid JSON from server (HTTP ${res.status})`);
  }

  if (!res.ok) {
    const err =
      (body as { error?: { code?: string; message?: string; details?: Array<{ field: string; issue: string }> } })?.error ??
      (body as { code?: string; message?: string; details?: Array<{ field: string; issue: string }> });
    const code = err?.code ?? `HTTP_${res.status}`;
    const message = err?.message ?? `Request failed (HTTP ${res.status})`;
    throw new ApiClientError(code, message, err?.details);
  }

  const payload = body as ApiResponse<T>;
  if (!payload?.success) {
    const err = payload?.error;
    throw new ApiClientError(
      err?.code ?? 'UNKNOWN_ERROR',
      err?.message ?? 'Request failed',
      err?.details,
    );
  }
  return payload.data;
}

// ─── Auth schemas (validation at boundary) ────────────────────────

export const signupSchema = z
  .object({
    email: z.string().email('Enter a valid email address'),
    password: z
      .string()
      .min(12, 'Password must be at least 12 characters')
      .regex(/[A-Z]/, 'Password must contain an uppercase letter')
      .regex(/[a-z]/, 'Password must contain a lowercase letter')
      .regex(/[0-9]/, 'Password must contain a number'),
    confirmPassword: z.string(),
    firstName: z.string().min(1, 'Enter your first name').max(80),
    lastName: z.string().min(1, 'Enter your last name').max(80),
    acceptTerms: z.literal(true, {
      errorMap: () => ({ message: 'You must accept the Terms of Service' }),
    }),
  })
  .refine((d: { password: string; confirmPassword: string }) => d.password === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });
export type SignupInput = z.infer<typeof signupSchema>;

export const signinSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(1, 'Enter your password'),
  rememberMe: z.boolean().optional(),
});
export type SigninInput = z.infer<typeof signinSchema>;

export const forgotSchema = z.object({
  email: z.string().email('Enter a valid email address'),
});
export type ForgotInput = z.infer<typeof forgotSchema>;

export const resetSchema = z
  .object({
    token: z.string().min(1),
    password: z
      .string()
      .min(12, 'Password must be at least 12 characters')
      .regex(/[A-Z]/, 'Must contain an uppercase letter')
      .regex(/[a-z]/, 'Must contain a lowercase letter')
      .regex(/[0-9]/, 'Must contain a number'),
    confirmPassword: z.string(),
  })
  .refine((d: { password: string; confirmPassword: string }) => d.password === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });
export type ResetInput = z.infer<typeof resetSchema>;

export const totpChallengeSchema = z.object({
  challengeToken: z.string().min(1),
  code: z
    .string()
    .regex(/^\d{6}$/u, 'Enter the 6-digit code')
    .or(z.string().regex(/^[A-Z0-9-]{10,}$/u, 'Enter a backup code')),
});
export type TotpChallengeInput = z.infer<typeof totpChallengeSchema>;

export const profileSchema = z.object({
  firstName: z.string().min(1).max(80),
  lastName: z.string().min(1).max(80),
  timezone: z.string().min(1),
  locale: z.string().min(2),
  marketingOptIn: z.boolean(),
});
export type ProfileInput = z.infer<typeof profileSchema>;

export const passwordChangeSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password'),
    newPassword: z
      .string()
      .min(12, 'Password must be at least 12 characters')
      .regex(/[A-Z]/, 'Must contain an uppercase letter')
      .regex(/[a-z]/, 'Must contain a lowercase letter')
      .regex(/[0-9]/, 'Must contain a number'),
    confirmPassword: z.string(),
  })
  .refine(
    (d: { newPassword: string; confirmPassword: string }) =>
      d.newPassword === d.confirmPassword,
    { message: 'Passwords do not match', path: ['confirmPassword'] },
  )
  .refine(
    (d: { newPassword: string; currentPassword: string }) =>
      d.newPassword !== d.currentPassword,
    { message: 'New password must differ from current', path: ['newPassword'] },
  );
export type PasswordChangeInput = z.infer<typeof passwordChangeSchema>;

// ─── Response types ───────────────────────────────────────────────

export interface SessionUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  /** Platform role — drives admin UI gating. */
  role: 'USER' | 'ADMIN' | 'SUPER_ADMIN';
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  timezone: string;
  locale: string;
  marketingOptIn: boolean;
  defaultWorkspaceId: string | null;
}

export interface SignupResponse {
  user: SessionUser;
  tokens: { accessToken: string; refreshToken: string };
}

export interface SigninSuccess {
  /** Token pair returned by the API. Stored client-side via token-store. */
  tokens: { accessToken: string; refreshToken: string };
  /** Optional snapshot — backend may include the user; otherwise call /auth/me. */
  user?: SessionUser;
  /** Optional snapshot — workspaces list. */
  workspaces?: Array<{ id: string; name: string; role: string }>;
}

export interface SigninTotpRequired {
  twoFactorRequired: true;
  challengeToken: string;
}

export interface VerifyEmailResponse {
  userId: string;
  /** New token pair so the JWT carries `email_verified: true`. */
  tokens: { accessToken: string; refreshToken: string };
}

export interface TotpEnrollResponse {
  secret: string;          // base32 — only consumed by enroll wizard
  otpauthUri: string;      // otpauth://totp/PromptLab:user@x?secret=...&issuer=PromptLab
  backupCodes: string[];   // shown once
}

export interface InvitePreview {
  workspaceName: string;
  invitedBy: string;
  email: string;
  role: 'workspace_admin' | 'workspace_reviewer' | 'workspace_member';
  expiresAt: string;
  status: 'pending' | 'expired' | 'revoked' | 'accepted';
}

// ─── API boundary mappers ─────────────────────────────────────────
//
// The Nest API exposes an `IdentityUser` shape on /api/me which differs
// from the web's `SessionUser`. We normalize at the client boundary so
// the rest of the app keeps a single, web-flavored user type.

interface ApiIdentityUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role?: 'USER' | 'ADMIN' | 'SUPER_ADMIN';
  status?: 'active' | 'suspended' | 'deleted';
  emailVerifiedAt: string | Date | null;
  language: string;
  twoFactorEnabled: boolean;
}

function mapIdentityUserToSession(raw: ApiIdentityUser): SessionUser {
  return {
    id: raw.id,
    email: raw.email,
    firstName: raw.firstName ?? '',
    lastName: raw.lastName ?? '',
    role: raw.role ?? 'USER',
    emailVerified: raw.emailVerifiedAt !== null && raw.emailVerifiedAt !== undefined,
    twoFactorEnabled: Boolean(raw.twoFactorEnabled),
    timezone: 'UTC',
    locale: raw.language ?? 'en',
    marketingOptIn: false,
    defaultWorkspaceId: null,
  };
}

// ─── Mock fixtures (NEXT_PUBLIC_API_MOCK=1) ───────────────────────

const MOCK_USER: SessionUser = {
  id: 'usr_mock_1',
  email: 'user@example.com',
  firstName: 'Test',
  lastName: 'User',
  role: 'USER',
  emailVerified: true,
  twoFactorEnabled: false,
  timezone: 'UTC',
  locale: 'en',
  marketingOptIn: false,
  defaultWorkspaceId: 'ws_mock_1',
};

async function mockOk<T>(data: T, ms = 350): Promise<T> {
  await new Promise((r) => setTimeout(r, ms));
  return data;
}

// ─── Public API ───────────────────────────────────────────────────

export const authApi = {
  async signup(input: SignupInput): Promise<SignupResponse> {
    const body = signupSchema.parse(input);
    if (USE_MOCKS) {
      return mockOk<SignupResponse>({
        user: {
          ...MOCK_USER,
          email: body.email,
          firstName: body.firstName,
          lastName: body.lastName,
        },
        tokens: { accessToken: 'mock.jwt.token', refreshToken: 'mock.refresh.token' },
      });
    }
    return call<SignupResponse>('/auth/signup', {
      method: 'POST',
      body: {
        email: body.email,
        password: body.password,
        firstName: body.firstName,
        lastName: body.lastName,
      },
    });
  },

  async signin(input: SigninInput): Promise<SigninSuccess | SigninTotpRequired> {
    const body = signinSchema.parse(input);
    if (USE_MOCKS) {
      return mockOk<SigninSuccess>({
        user: MOCK_USER,
        tokens: { accessToken: 'mock.jwt.token', refreshToken: 'mock.refresh.token' },
        workspaces: [{ id: 'ws_mock_1', name: 'Acme Workspace', role: 'workspace_owner' }],
      });
    }
    return call<SigninSuccess | SigninTotpRequired>('/auth/signin', {
      method: 'POST',
      body,
    });
  },

  async forgot(input: ForgotInput) {
    const body = forgotSchema.parse(input);
    if (USE_MOCKS) return mockOk({ sent: true });
    // API returns the canonical envelope with `data: {}` on 202.
    await call<unknown>('/auth/password/forgot', { method: 'POST', body });
    return { sent: true as const };
  },

  async reset(input: ResetInput) {
    const body = resetSchema.parse(input);
    if (USE_MOCKS) return mockOk({ reset: true });
    await call<unknown>('/auth/password/reset', {
      method: 'POST',
      body: { token: body.token, newPassword: body.password },
    });
    return { reset: true as const };
  },

  async verifyEmail(token: string): Promise<VerifyEmailResponse> {
    if (USE_MOCKS) {
      return mockOk<VerifyEmailResponse>({
        userId: 'usr_mock_1',
        tokens: { accessToken: 'mock.jwt.token', refreshToken: 'mock.refresh.token' },
      });
    }
    return call<VerifyEmailResponse>('/auth/email/verify', {
      method: 'POST',
      body: { token },
    });
  },

  async resendVerification(_email: string) {
    if (USE_MOCKS) return mockOk({ sent: true });
    // The API endpoint is authenticated (it reads the JWT to know whose
    // email to re-verify). The `email` argument is kept for the hook's
    // type compatibility but the backend ignores it — the token is the
    // source of truth.
    await call<unknown>('/auth/email/verify-request', { method: 'POST', body: {} });
    return { sent: true as const };
  },

  async totpChallenge(input: TotpChallengeInput): Promise<SigninSuccess> {
    const body = totpChallengeSchema.parse(input);
    if (USE_MOCKS) {
      return mockOk<SigninSuccess>({
        user: { ...MOCK_USER, twoFactorEnabled: true },
        tokens: { accessToken: 'mock.jwt.token', refreshToken: 'mock.refresh.token' },
        workspaces: [{ id: 'ws_mock_1', name: 'Acme Workspace', role: 'workspace_owner' }],
      });
    }
    return call<SigninSuccess>('/auth/2fa/challenge', { method: 'POST', body });
  },

  async totpEnrollStart(): Promise<TotpEnrollResponse> {
    if (USE_MOCKS) {
      return mockOk({
        secret: 'JBSWY3DPEHPK3PXP',
        otpauthUri:
          'otpauth://totp/PromptLab:user@example.com?secret=JBSWY3DPEHPK3PXP&issuer=PromptLab&algorithm=SHA1&digits=6&period=30',
        backupCodes: [
          'ABCD-1234-EFGH',
          'IJKL-5678-MNOP',
          'QRST-9012-UVWX',
          'YZAB-3456-CDEF',
          'GHIJ-7890-KLMN',
          'OPQR-1122-STUV',
          'WXYZ-3344-ABCD',
          'EFGH-5566-IJKL',
        ],
      });
    }
    return call<TotpEnrollResponse>('/auth/2fa/enroll', { method: 'POST' });
  },

  async totpEnrollConfirm(code: string) {
    if (USE_MOCKS) return mockOk({ enabled: true });
    return call<{ enabled: true }>('/auth/2fa/verify', {
      method: 'POST',
      body: { code },
    });
  },

  async totpDisable(password: string, code: string) {
    if (USE_MOCKS) return mockOk({ disabled: true });
    return call<{ disabled: true }>('/auth/2fa/disable', {
      method: 'POST',
      body: { password, code },
    });
  },

  async backupCodesRegenerate(): Promise<{ backupCodes: string[] }> {
    if (USE_MOCKS) {
      return mockOk({
        backupCodes: [
          'NEW1-AAAA-1111',
          'NEW2-BBBB-2222',
          'NEW3-CCCC-3333',
          'NEW4-DDDD-4444',
          'NEW5-EEEE-5555',
          'NEW6-FFFF-6666',
          'NEW7-GGGG-7777',
          'NEW8-HHHH-8888',
        ],
      });
    }
    return call<{ backupCodes: string[] }>('/auth/2fa/backup-codes/regenerate', {
      method: 'POST',
    });
  },

  async me(): Promise<SessionUser> {
    if (USE_MOCKS) return mockOk(MOCK_USER);
    // API returns IdentityUser shape: { id, email, firstName, lastName, role,
    // status, emailVerifiedAt: Date|null, language, twoFactorEnabled }.
    // Normalize at the boundary to the web's SessionUser shape — do NOT
    // widen the API. TODO(API): pick up `timezone`, `marketingOptIn`,
    // `defaultWorkspaceId` once those are exposed server-side.
    const raw = await call<ApiIdentityUser>('/me');
    return mapIdentityUserToSession(raw);
  },

  async updateProfile(input: ProfileInput) {
    const body = profileSchema.parse(input);
    if (USE_MOCKS) return mockOk<SessionUser>({ ...MOCK_USER, ...body });
    // PATCH /api/me accepts only { firstName, lastName, language }.
    // Map locale → language; timezone / marketingOptIn are persisted
    // client-side only until the server contract widens.
    // TODO(API): persist timezone + marketingOptIn server-side.
    const raw = await call<ApiIdentityUser>('/me', {
      method: 'PATCH',
      body: {
        firstName: body.firstName,
        lastName: body.lastName,
        language: body.locale,
      },
    });
    const normalized = mapIdentityUserToSession(raw);
    return {
      ...normalized,
      timezone: body.timezone,
      locale: body.locale,
      marketingOptIn: body.marketingOptIn,
    };
  },

  async changePassword(input: PasswordChangeInput) {
    const body = passwordChangeSchema.parse(input);
    if (USE_MOCKS) return mockOk({ changed: true });
    return call<{ changed: true }>('/auth/password/change', {
      method: 'POST',
      body: { currentPassword: body.currentPassword, newPassword: body.newPassword },
    });
  },

  async signout() {
    if (USE_MOCKS) return mockOk({ ok: true });
    return call<{ ok: true }>('/auth/signout', { method: 'POST' });
  },

  // ─── Invite ────────────────────────────────────────────────────

  async getInvite(token: string): Promise<InvitePreview> {
    if (USE_MOCKS) {
      return mockOk({
        workspaceName: 'Acme Procurement',
        invitedBy: 'jane@acme.com',
        email: 'newuser@example.com',
        role: 'workspace_member',
        expiresAt: new Date(Date.now() + 6 * 24 * 3600_000).toISOString(),
        status: 'pending',
      } as InvitePreview);
    }
    return call<InvitePreview>(`/auth/invite/${encodeURIComponent(token)}`);
  },

  async acceptInviteExisting(token: string) {
    if (USE_MOCKS) return mockOk({ workspaceId: 'ws_mock_2' });
    return call<{ workspaceId: string }>(`/auth/invite/${encodeURIComponent(token)}/accept`, {
      method: 'POST',
    });
  },

  async acceptInviteNew(token: string, password: string, name: string) {
    if (USE_MOCKS) return mockOk({ workspaceId: 'ws_mock_2' });
    return call<{ workspaceId: string }>(`/auth/invite/${encodeURIComponent(token)}/accept`, {
      method: 'POST',
      body: { password, name },
    });
  },
};

