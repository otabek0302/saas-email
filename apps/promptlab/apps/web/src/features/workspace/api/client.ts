/**
 * Typed workspace API client (TASK-023 / TASK-024).
 *
 * - Every call attaches `X-Workspace-Id` header (mandatory workspace tenancy).
 * - Validates request payloads with Zod; rejects malformed input pre-flight.
 * - Mock-friendly when `NEXT_PUBLIC_API_MOCK === '1'`.
 */

import { z } from 'zod';
import type { ApiResponse, WorkspaceRole } from '@promptlab/types';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? '/api';
const USE_MOCKS = process.env.NEXT_PUBLIC_API_MOCK === '1';

export class WorkspaceApiError extends Error {
  readonly code: string;
  readonly details: Array<{ field: string; issue: string }> | undefined;

  constructor(code: string, message: string, details?: Array<{ field: string; issue: string }>) {
    super(message);
    this.name = 'WorkspaceApiError';
    this.code = code;
    this.details = details;
  }
}

type FetchOpts = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  workspaceId: string;        // REQUIRED — workspace tenancy contract
  signal?: AbortSignal;
};

async function call<T>(path: string, opts: FetchOpts): Promise<T> {
  if (!opts.workspaceId) {
    throw new WorkspaceApiError(
      'MISSING_WORKSPACE',
      'Workspace ID is required for this request',
    );
  }
  const init: RequestInit = {
    method: opts.method ?? 'GET',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-Workspace-Id': opts.workspaceId,
    },
    credentials: 'include',
  };
  if (opts.body !== undefined) init.body = JSON.stringify(opts.body);
  if (opts.signal) init.signal = opts.signal;
  const res = await fetch(`${API_BASE}${path}`, init);

  let payload: ApiResponse<T>;
  try {
    payload = (await res.json()) as ApiResponse<T>;
  } catch {
    throw new WorkspaceApiError('NETWORK_ERROR', `Invalid JSON from server (HTTP ${res.status})`);
  }
  if (!payload.success) {
    throw new WorkspaceApiError(payload.error.code, payload.error.message, payload.error.details);
  }
  return payload.data;
}

// ─── Schemas ──────────────────────────────────────────────────────

export const workspaceSettingsSchema = z.object({
  name: z.string().min(2, 'Workspace name is required').max(80),
  domain: z
    .string()
    .max(120)
    .regex(/^([a-z0-9-]+\.)+[a-z]{2,}$|^$/i, 'Enter a valid domain (e.g. acme.com)')
    .optional()
    .or(z.literal('')),
  timezone: z.string().min(1),
  defaultCurrency: z.string().length(3, 'Use a 3-letter ISO currency code'),
  confidenceThreshold: z
    .number()
    .min(0.5, 'Threshold must be at least 0.50')
    .max(0.99, 'Threshold must be 0.99 or lower'),
  autoConfirmEnabled: z.boolean(),
});
export type WorkspaceSettingsInput = z.infer<typeof workspaceSettingsSchema>;

export const inviteSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  role: z.enum(['workspace_admin', 'workspace_reviewer', 'workspace_member']),
  message: z.string().max(500).optional(),
});
export type InviteInput = z.infer<typeof inviteSchema>;

// ─── Response types ───────────────────────────────────────────────

export interface WorkspaceSettings {
  id: string;
  name: string;
  domain: string | null;
  timezone: string;
  defaultCurrency: string;
  plan: 'trial' | 'free' | 'pro' | 'enterprise' | 'custom';
  seatLimit: number;
  seatUsed: number;
  confidenceThreshold: number;
  autoConfirmEnabled: boolean;
  createdAt: string;
}

export interface Member {
  id: string;             // membership id
  userId: string;
  email: string;
  name: string;
  role: WorkspaceRole;
  status: 'active' | 'invited' | 'suspended';
  joinedAt: string;
  lastActiveAt: string | null;
  avatarUrl: string | null;
}

export interface InvitePending {
  id: string;
  email: string;
  role: Exclude<WorkspaceRole, 'workspace_owner'>;
  invitedAt: string;
  expiresAt: string;
  invitedBy: string;
}

// ─── Mocks ────────────────────────────────────────────────────────

const MOCK_WORKSPACE: WorkspaceSettings = {
  id: 'ws_mock_1',
  name: 'Acme Procurement',
  domain: 'acme.com',
  timezone: 'UTC',
  defaultCurrency: 'USD',
  plan: 'pro',
  seatLimit: 10,
  seatUsed: 4,
  confidenceThreshold: 0.9,
  autoConfirmEnabled: false,
  createdAt: '2025-11-04T10:00:00.000Z',
};

const MOCK_MEMBERS: Member[] = [
  {
    id: 'mem_1',
    userId: 'usr_1',
    email: 'jane@acme.com',
    name: 'Jane Cooper',
    role: 'workspace_owner',
    status: 'active',
    joinedAt: '2025-11-04T10:00:00.000Z',
    lastActiveAt: '2026-05-12T08:32:00.000Z',
    avatarUrl: null,
  },
  {
    id: 'mem_2',
    userId: 'usr_2',
    email: 'leslie@acme.com',
    name: 'Leslie Alexander',
    role: 'workspace_admin',
    status: 'active',
    joinedAt: '2025-12-01T10:00:00.000Z',
    lastActiveAt: '2026-05-11T14:11:00.000Z',
    avatarUrl: null,
  },
  {
    id: 'mem_3',
    userId: 'usr_3',
    email: 'cameron@acme.com',
    name: 'Cameron Williamson',
    role: 'workspace_reviewer',
    status: 'active',
    joinedAt: '2026-01-15T10:00:00.000Z',
    lastActiveAt: '2026-05-10T09:22:00.000Z',
    avatarUrl: null,
  },
  {
    id: 'mem_4',
    userId: 'usr_4',
    email: 'esther@acme.com',
    name: 'Esther Howard',
    role: 'workspace_member',
    status: 'active',
    joinedAt: '2026-03-08T10:00:00.000Z',
    lastActiveAt: null,
    avatarUrl: null,
  },
];

const MOCK_INVITES: InvitePending[] = [
  {
    id: 'inv_1',
    email: 'pending@acme.com',
    role: 'workspace_member',
    invitedAt: '2026-05-09T10:00:00.000Z',
    expiresAt: '2026-05-16T10:00:00.000Z',
    invitedBy: 'jane@acme.com',
  },
];

async function mockOk<T>(data: T, ms = 250): Promise<T> {
  await new Promise((r) => setTimeout(r, ms));
  return data;
}

// ─── Public API ───────────────────────────────────────────────────

export const workspaceApi = {
  async getSettings(workspaceId: string): Promise<WorkspaceSettings> {
    if (USE_MOCKS) return mockOk(MOCK_WORKSPACE);
    return call<WorkspaceSettings>('/workspace/settings', { workspaceId });
  },

  async updateSettings(workspaceId: string, input: WorkspaceSettingsInput): Promise<WorkspaceSettings> {
    const body = workspaceSettingsSchema.parse(input);
    if (USE_MOCKS) return mockOk({ ...MOCK_WORKSPACE, ...body });
    return call<WorkspaceSettings>('/workspace/settings', {
      workspaceId,
      method: 'PATCH',
      body,
    });
  },

  async listMembers(workspaceId: string): Promise<Member[]> {
    if (USE_MOCKS) return mockOk(MOCK_MEMBERS);
    return call<Member[]>('/workspace/members', { workspaceId });
  },

  async changeRole(workspaceId: string, memberId: string, role: WorkspaceRole): Promise<Member> {
    if (USE_MOCKS) {
      const found = MOCK_MEMBERS.find((m) => m.id === memberId);
      if (!found) throw new WorkspaceApiError('NOT_FOUND', 'Member not found');
      return mockOk({ ...found, role });
    }
    return call<Member>(`/workspace/members/${encodeURIComponent(memberId)}/role`, {
      workspaceId,
      method: 'PATCH',
      body: { role },
    });
  },

  async removeMember(workspaceId: string, memberId: string): Promise<{ removed: true }> {
    if (USE_MOCKS) return mockOk({ removed: true });
    return call<{ removed: true }>(`/workspace/members/${encodeURIComponent(memberId)}`, {
      workspaceId,
      method: 'DELETE',
    });
  },

  async listInvites(workspaceId: string): Promise<InvitePending[]> {
    if (USE_MOCKS) return mockOk(MOCK_INVITES);
    return call<InvitePending[]>('/workspace/invites', { workspaceId });
  },

  async createInvite(workspaceId: string, input: InviteInput): Promise<InvitePending> {
    const body = inviteSchema.parse(input);
    if (USE_MOCKS) {
      return mockOk<InvitePending>({
        id: `inv_${Date.now()}`,
        email: body.email,
        role: body.role,
        invitedAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 7 * 24 * 3600_000).toISOString(),
        invitedBy: 'jane@acme.com',
      });
    }
    return call<InvitePending>('/workspace/invites', {
      workspaceId,
      method: 'POST',
      body,
    });
  },

  async revokeInvite(workspaceId: string, inviteId: string): Promise<{ revoked: true }> {
    if (USE_MOCKS) return mockOk({ revoked: true });
    return call<{ revoked: true }>(`/workspace/invites/${encodeURIComponent(inviteId)}`, {
      workspaceId,
      method: 'DELETE',
    });
  },

  async resendInvite(workspaceId: string, inviteId: string): Promise<{ sent: true }> {
    if (USE_MOCKS) return mockOk({ sent: true });
    return call<{ sent: true }>(
      `/workspace/invites/${encodeURIComponent(inviteId)}/resend`,
      { workspaceId, method: 'POST' },
    );
  },
};
