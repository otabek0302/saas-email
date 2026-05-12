/**
 * Typed auth API client (TASK-013 / TASK-014 / TASK-024).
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

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? '/api';
const USE_MOCKS = process.env.NEXT_PUBLIC_API_MOCK === '1';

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

  const init: RequestInit = {
    method: opts.method ?? 'GET',
    headers,
    credentials: 'include',
  };
  if (opts.body !== undefined) init.body = JSON.stringify(opts.body);
  if (opts.signal) init.signal = opts.signal;

  const res = await fetch(`${API_BASE}${path}`, init);

  let payload: ApiResponse<T>;
  try {
    payload = (await res.json()) as ApiResponse<T>;
  } catch {
    throw new ApiClientError('NETWORK_ERROR', `Invalid JSON from server (HTTP ${res.status})`);
  }

  if (!payload.success) {
    throw new ApiClientError(
      payload.error.code,
      payload.error.message,
      payload.error.details,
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
    name: z.string().min(2, 'Enter your full name').max(80),
    workspaceName: z.string().min(2, 'Enter a workspace name').max(80),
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
  name: z.string().min(2).max(80),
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
  name: string;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  timezone: string;
  locale: string;
  marketingOptIn: boolean;
  defaultWorkspaceId: string | null;
}

export interface SigninSuccess {
  user: SessionUser;
  accessToken: string;
  workspaces: Array<{ id: string; name: string; role: string }>;
}

export interface SigninTotpRequired {
  totpRequired: true;
  challengeToken: string;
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

// ─── Mock fixtures (NEXT_PUBLIC_API_MOCK=1) ───────────────────────

const MOCK_USER: SessionUser = {
  id: 'usr_mock_1',
  email: 'demo@promptlab.dev',
  name: 'Demo User',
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
  async signup(input: SignupInput) {
    const body = signupSchema.parse(input);
    if (USE_MOCKS) return mockOk({ pendingVerification: true, email: body.email });
    return call<{ pendingVerification: boolean; email: string }>('/auth/signup', {
      method: 'POST',
      body: {
        email: body.email,
        password: body.password,
        name: body.name,
        workspaceName: body.workspaceName,
      },
    });
  },

  async signin(input: SigninInput): Promise<SigninSuccess | SigninTotpRequired> {
    const body = signinSchema.parse(input);
    if (USE_MOCKS) {
      return mockOk<SigninSuccess>({
        user: MOCK_USER,
        accessToken: 'mock.jwt.token',
        workspaces: [{ id: 'ws_mock_1', name: 'Demo Workspace', role: 'workspace_owner' }],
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
    return call<{ sent: true }>('/auth/forgot-password', { method: 'POST', body });
  },

  async reset(input: ResetInput) {
    const body = resetSchema.parse(input);
    if (USE_MOCKS) return mockOk({ reset: true });
    return call<{ reset: true }>('/auth/reset-password', {
      method: 'POST',
      body: { token: body.token, password: body.password },
    });
  },

  async verifyEmail(token: string) {
    if (USE_MOCKS) return mockOk({ verified: true, email: MOCK_USER.email });
    return call<{ verified: boolean; email: string }>('/auth/verify-email', {
      method: 'POST',
      body: { token },
    });
  },

  async resendVerification(email: string) {
    if (USE_MOCKS) return mockOk({ sent: true });
    return call<{ sent: true }>('/auth/resend-verification', {
      method: 'POST',
      body: { email },
    });
  },

  async totpChallenge(input: TotpChallengeInput): Promise<SigninSuccess> {
    const body = totpChallengeSchema.parse(input);
    if (USE_MOCKS) {
      return mockOk<SigninSuccess>({
        user: { ...MOCK_USER, twoFactorEnabled: true },
        accessToken: 'mock.jwt.token',
        workspaces: [{ id: 'ws_mock_1', name: 'Demo Workspace', role: 'workspace_owner' }],
      });
    }
    return call<SigninSuccess>('/auth/totp/challenge', { method: 'POST', body });
  },

  async totpEnrollStart(): Promise<TotpEnrollResponse> {
    if (USE_MOCKS) {
      return mockOk({
        secret: 'JBSWY3DPEHPK3PXP',
        otpauthUri:
          'otpauth://totp/PromptLab:demo@promptlab.dev?secret=JBSWY3DPEHPK3PXP&issuer=PromptLab&algorithm=SHA1&digits=6&period=30',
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
    return call<TotpEnrollResponse>('/auth/totp/enroll/start', { method: 'POST' });
  },

  async totpEnrollConfirm(code: string) {
    if (USE_MOCKS) return mockOk({ enabled: true });
    return call<{ enabled: true }>('/auth/totp/enroll/confirm', {
      method: 'POST',
      body: { code },
    });
  },

  async totpDisable(password: string, code: string) {
    if (USE_MOCKS) return mockOk({ disabled: true });
    return call<{ disabled: true }>('/auth/totp/disable', {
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
    return call<{ backupCodes: string[] }>('/auth/totp/backup-codes/regenerate', {
      method: 'POST',
    });
  },

  async me(): Promise<SessionUser> {
    if (USE_MOCKS) return mockOk(MOCK_USER);
    return call<SessionUser>('/auth/me');
  },

  async updateProfile(input: ProfileInput) {
    const body = profileSchema.parse(input);
    if (USE_MOCKS) return mockOk<SessionUser>({ ...MOCK_USER, ...body });
    return call<SessionUser>('/auth/me', { method: 'PATCH', body });
  },

  async changePassword(input: PasswordChangeInput) {
    const body = passwordChangeSchema.parse(input);
    if (USE_MOCKS) return mockOk({ changed: true });
    return call<{ changed: true }>('/auth/password', {
      method: 'POST',
      body: { currentPassword: body.currentPassword, newPassword: body.newPassword },
    });
  },

  async signout() {
    if (USE_MOCKS) return mockOk({ ok: true });
    return call<{ ok: true }>('/auth/signout', { method: 'POST' });
  },

  // ─── Invite (TASK-024) ─────────────────────────────────────────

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

// ─── OAuth helpers ────────────────────────────────────────────────

export function googleOAuthUrl(next?: string): string {
  const params = new URLSearchParams();
  if (next) params.set('next', next);
  const qs = params.toString();
  // Top-level navigation must reach the API directly (Next.js doesn't
  // proxy /api/* unless Caddy is in front). In dev when the page is
  // served on :3000, the API lives on :4000. In prod (or via Caddy on
  // :80/:443) the relative /api path proxies correctly.
  let base = API_BASE;
  if (typeof window !== 'undefined' && window.location.port === '3000') {
    base = `${window.location.protocol}//${window.location.hostname}:4000/api`;
  }
  return `${base}/auth/oauth/google${qs ? `?${qs}` : ''}`;
}
