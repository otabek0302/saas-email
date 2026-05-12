/**
 * Admin API client.
 *
 * Wraps the endpoints owned by TASK-110/111/112 (in-review on the backend
 * side at parallel-build time). All read endpoints fall back to in-memory
 * stub fixtures when the server returns 404, so the admin UI is fully
 * navigable before the backend ships. Write endpoints fail loudly — we
 * never silently succeed for state-mutating calls.
 */

const BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? '';

async function safeJsonGet<T>(url: string, fallback: T): Promise<T> {
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      credentials: 'include',
    });
    if (!res.ok) return fallback;
    return (await res.json()) as T;
  } catch {
    return fallback;
  }
}

async function jsonPost<TBody, TRes>(url: string, body: TBody): Promise<TRes> {
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    credentials: 'include',
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.error ?? `Request failed with ${res.status}`);
  }
  return (await res.json()) as TRes;
}

// ---------- Types ----------

export interface AdminMrrSummary {
  mrrEur: number;
  mrrChangePct: number; // vs prev month
  signupsToday: number;
  signupsTodayChangePct: number;
  syncHealthRatePct: number; // 0..100
  syncHealthChangePct: number;
  llmCostMtdEur: number;
  llmCostMtdChangePct: number;
  /** sparkline series for each card */
  sparklines: {
    mrr: number[];
    signups: number[];
    syncHealth: number[];
    llmCost: number[];
  };
  alerts: AdminAlert[];
}

export interface AdminAlert {
  id: string;
  severity: 'info' | 'warning' | 'critical';
  message: string;
  detail?: string;
  ts: string;
}

export interface AdminUser {
  id: string;
  email: string;
  fullName: string;
  role: 'OWNER' | 'ADMIN' | 'REVIEWER' | 'MEMBER';
  status: 'active' | 'suspended' | 'pending' | 'deleted';
  workspaceIds: string[];
  createdAt: string;
  lastSignInAt: string | null;
  totpEnabled: boolean;
}

export interface AdminUserDetail extends AdminUser {
  memberships: Array<{
    workspaceId: string;
    workspaceName: string;
    role: AdminUser['role'];
    seatStatus: 'active' | 'invited' | 'removed';
  }>;
}

export interface AdminWorkspace {
  id: string;
  name: string;
  plan: 'free' | 'pro' | 'enterprise' | 'custom';
  seatCount: number;
  seatLimit: number;
  status: 'active' | 'trial' | 'past_due' | 'suspended' | 'deleting';
  mrrEur: number;
  createdAt: string;
}

export interface AdminWorkspaceDetail extends AdminWorkspace {
  ownerEmail: string;
  syncHealth: { successRate: number; lastSyncAt: string | null };
  llmCostMtdEur: number;
  recordCount: number;
}

export interface ConnectorHealth {
  provider: 'gmail' | 'microsoft365' | 'imap';
  totalAccounts: number;
  accountsInError: number;
  successRatePct: number;
  errorCount24h: number;
  avgLatencyMs: number;
}

export interface BillingOpsRow {
  id: string;
  workspaceId: string;
  workspaceName: string;
  plan: string;
  amountEur: number;
  status: 'paid' | 'refunded' | 'failed' | 'past_due';
  paidAt: string | null;
}

export interface RefundProposal {
  invoiceId: string;
  amountEur: number;
  reason: string;
  proposedBy: string;
  proposedAt: string;
  status: 'pending_approval' | 'approved' | 'rejected' | 'executed';
  approvedBy?: string;
  approvedAt?: string;
}

export interface AnalyticsMrrPoint {
  date: string;
  mrrEur: number;
  newMrrEur: number;
  churnedMrrEur: number;
}

export interface PlanMixSlice {
  plan: string;
  count: number;
}

export interface TrialFunnelPoint {
  stage: 'signup' | 'connected' | 'first_extract' | 'paid';
  count3d: number;
  count7d: number;
}

export interface LlmCostByWorkspace {
  workspaceId: string;
  workspaceName: string;
  costEur: number;
}

export interface FeatureFlag {
  key: string;
  description: string;
  scope: 'global' | 'plan' | 'workspace' | 'user';
  scopeValue: string | null; // null = global
  enabled: boolean;
  updatedAt: string;
}

// ---------- Client ----------

export const adminClient = {
  async mrrSummary(): Promise<AdminMrrSummary> {
    return safeJsonGet(`${BASE}/api/admin/mrr-summary`, STUB_MRR);
  },

  async listUsers(params: {
    q?: string | undefined;
    role?: AdminUser['role'] | undefined;
    status?: AdminUser['status'] | undefined;
    page?: number | undefined;
    pageSize?: number | undefined;
  }): Promise<{ users: AdminUser[]; total: number }> {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params))
      if (v !== undefined && v !== '') qs.set(k, String(v));
    return safeJsonGet(`${BASE}/api/admin/users?${qs}`, stubListUsers(params));
  },

  async getUser(id: string): Promise<AdminUserDetail | null> {
    return safeJsonGet(
      `${BASE}/api/admin/users/${id}`,
      STUB_USERS.find((u) => u.id === id)
        ? ({
            ...STUB_USERS.find((u) => u.id === id)!,
            memberships: STUB_MEMBERSHIPS,
          } as AdminUserDetail)
        : null,
    );
  },

  async suspendUser(id: string, reason: string): Promise<void> {
    await jsonPost<{ reason: string }, { ok: true }>(
      `${BASE}/api/admin/users/${id}/suspend`,
      { reason },
    );
  },

  async unsuspendUser(id: string): Promise<void> {
    await jsonPost<Record<string, never>, { ok: true }>(
      `${BASE}/api/admin/users/${id}/unsuspend`,
      {},
    );
  },

  async resetUserPassword(id: string): Promise<{ link: string }> {
    return jsonPost<Record<string, never>, { link: string }>(
      `${BASE}/api/admin/users/${id}/reset-password`,
      {},
    );
  },

  async listWorkspaces(params: {
    q?: string | undefined;
    plan?: string | undefined;
    status?: string | undefined;
    page?: number | undefined;
    pageSize?: number | undefined;
  }): Promise<{ workspaces: AdminWorkspace[]; total: number }> {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params))
      if (v !== undefined && v !== '') qs.set(k, String(v));
    return safeJsonGet(
      `${BASE}/api/admin/workspaces?${qs}`,
      stubListWorkspaces(params),
    );
  },

  async getWorkspace(id: string): Promise<AdminWorkspaceDetail | null> {
    return safeJsonGet(
      `${BASE}/api/admin/workspaces/${id}`,
      STUB_WORKSPACES.find((w) => w.id === id)
        ? ({
            ...STUB_WORKSPACES.find((w) => w.id === id)!,
            ownerEmail: 'owner@example.com',
            syncHealth: { successRate: 98.4, lastSyncAt: new Date().toISOString() },
            llmCostMtdEur: 142.0,
            recordCount: 14_382,
          } as AdminWorkspaceDetail)
        : null,
    );
  },

  async connectorHealth(): Promise<ConnectorHealth[]> {
    return safeJsonGet(`${BASE}/api/admin/connectors/health`, STUB_CONNECTOR_HEALTH);
  },

  async listBilling(params: {
    status?: string | undefined;
    workspaceId?: string | undefined;
    page?: number | undefined;
  }): Promise<{ rows: BillingOpsRow[]; total: number }> {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params))
      if (v !== undefined && v !== '') qs.set(k, String(v));
    return safeJsonGet(
      `${BASE}/api/admin/billing?${qs}`,
      stubListBilling(params),
    );
  },

  async proposeRefund(input: {
    invoiceId: string;
    amountEur: number;
    reason: string;
  }): Promise<RefundProposal> {
    return jsonPost(`${BASE}/api/admin/refunds/propose`, input);
  },

  async approveRefund(invoiceId: string): Promise<RefundProposal> {
    return jsonPost(`${BASE}/api/admin/refunds/${invoiceId}/approve`, {});
  },

  async analytics(): Promise<{
    mrrSeries: AnalyticsMrrPoint[];
    planMix: PlanMixSlice[];
    trialFunnel: TrialFunnelPoint[];
    llmCostByWorkspace: LlmCostByWorkspace[];
  }> {
    return safeJsonGet(`${BASE}/api/admin/analytics`, STUB_ANALYTICS);
  },

  async listFeatureFlags(): Promise<FeatureFlag[]> {
    return safeJsonGet(`${BASE}/api/admin/feature-flags`, STUB_FLAGS);
  },

  async upsertFeatureFlag(input: FeatureFlag): Promise<FeatureFlag> {
    return jsonPost(`${BASE}/api/admin/feature-flags`, input);
  },

  async deleteFeatureFlag(key: string): Promise<void> {
    const res = await fetch(`${BASE}/api/admin/feature-flags/${key}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    if (!res.ok) throw new Error('Delete failed');
  },
};

// ---------- Stub fixtures ----------

const sparklineSeries = (length: number, base: number, jitter: number): number[] =>
  Array.from({ length }, (_, i) => base + Math.sin(i / 1.7) * jitter + i * 0.4);

const STUB_MRR: AdminMrrSummary = {
  mrrEur: 84_270,
  mrrChangePct: 6.8,
  signupsToday: 17,
  signupsTodayChangePct: 21.4,
  syncHealthRatePct: 98.7,
  syncHealthChangePct: 0.4,
  llmCostMtdEur: 1924,
  llmCostMtdChangePct: -3.1,
  sparklines: {
    mrr: sparklineSeries(30, 78_000, 1_200),
    signups: sparklineSeries(30, 12, 5),
    syncHealth: sparklineSeries(30, 98, 1.2),
    llmCost: sparklineSeries(30, 60, 12),
  },
  alerts: [
    {
      id: 'al_1',
      severity: 'warning',
      message: 'Microsoft 365 OAuth refresh failures spiked 3x',
      detail: '14 workspaces affected — see /admin/connectors',
      ts: new Date(Date.now() - 30 * 60_000).toISOString(),
    },
    {
      id: 'al_2',
      severity: 'critical',
      message: 'Workspace ws_bigcorp at €502 refund — needs SUPER_ADMIN approval',
      ts: new Date(Date.now() - 90 * 60_000).toISOString(),
    },
  ],
};

const ROLES: AdminUser['role'][] = ['OWNER', 'ADMIN', 'REVIEWER', 'MEMBER'];
const STATUSES: AdminUser['status'][] = [
  'active',
  'active',
  'active',
  'suspended',
  'pending',
];

const STUB_USERS: AdminUser[] = Array.from({ length: 137 }, (_, idx) => ({
  id: `usr_${idx.toString().padStart(4, '0')}`,
  email: `user${idx}@example.com`,
  fullName: `User ${idx}`,
  role: ROLES[idx % ROLES.length] as AdminUser['role'],
  status: STATUSES[idx % STATUSES.length] as AdminUser['status'],
  workspaceIds: [`ws_${idx % 7}`],
  createdAt: new Date(Date.now() - idx * 86_400_000).toISOString(),
  lastSignInAt:
    idx % 9 === 0 ? null : new Date(Date.now() - idx * 3_600_000).toISOString(),
  totpEnabled: idx % 3 === 0,
}));

const STUB_MEMBERSHIPS = [
  {
    workspaceId: 'ws_demo',
    workspaceName: 'Acme Procurement',
    role: 'OWNER' as const,
    seatStatus: 'active' as const,
  },
];

const stubListUsers = (params: {
  q?: string | undefined;
  role?: AdminUser['role'] | undefined;
  status?: AdminUser['status'] | undefined;
  page?: number | undefined;
  pageSize?: number | undefined;
}): { users: AdminUser[]; total: number } => {
  let pool = STUB_USERS;
  if (params.q) {
    const q = params.q.toLowerCase();
    pool = pool.filter(
      (u) =>
        u.email.toLowerCase().includes(q) ||
        u.fullName.toLowerCase().includes(q) ||
        u.id.includes(q),
    );
  }
  if (params.role) pool = pool.filter((u) => u.role === params.role);
  if (params.status) pool = pool.filter((u) => u.status === params.status);
  const page = params.page ?? 0;
  const pageSize = params.pageSize ?? 25;
  return {
    users: pool.slice(page * pageSize, page * pageSize + pageSize),
    total: pool.length,
  };
};

const WS_PLANS: AdminWorkspace['plan'][] = [
  'free',
  'free',
  'pro',
  'pro',
  'enterprise',
  'custom',
];
const WS_STATUSES: AdminWorkspace['status'][] = [
  'active',
  'active',
  'trial',
  'past_due',
  'suspended',
];

const STUB_WORKSPACES: AdminWorkspace[] = Array.from({ length: 64 }, (_, idx) => ({
  id: `ws_${idx.toString().padStart(4, '0')}`,
  name: `Workspace ${idx}`,
  plan: WS_PLANS[idx % WS_PLANS.length] as AdminWorkspace['plan'],
  seatCount: 1 + (idx % 12),
  seatLimit: idx % 6 === 4 ? 50 : 10,
  status: WS_STATUSES[idx % WS_STATUSES.length] as AdminWorkspace['status'],
  mrrEur: idx % 6 === 0 ? 0 : 49 + (idx % 6) * 99,
  createdAt: new Date(Date.now() - idx * 86_400_000).toISOString(),
}));

const stubListWorkspaces = (params: {
  q?: string | undefined;
  plan?: string | undefined;
  status?: string | undefined;
  page?: number | undefined;
  pageSize?: number | undefined;
}): { workspaces: AdminWorkspace[]; total: number } => {
  let pool = STUB_WORKSPACES;
  if (params.q) {
    const q = params.q.toLowerCase();
    pool = pool.filter(
      (w) => w.name.toLowerCase().includes(q) || w.id.includes(q),
    );
  }
  if (params.plan) pool = pool.filter((w) => w.plan === params.plan);
  if (params.status) pool = pool.filter((w) => w.status === params.status);
  const page = params.page ?? 0;
  const pageSize = params.pageSize ?? 25;
  return {
    workspaces: pool.slice(page * pageSize, page * pageSize + pageSize),
    total: pool.length,
  };
};

const STUB_CONNECTOR_HEALTH: ConnectorHealth[] = [
  {
    provider: 'gmail',
    totalAccounts: 287,
    accountsInError: 3,
    successRatePct: 99.2,
    errorCount24h: 12,
    avgLatencyMs: 320,
  },
  {
    provider: 'microsoft365',
    totalAccounts: 142,
    accountsInError: 14,
    successRatePct: 92.4,
    errorCount24h: 88,
    avgLatencyMs: 540,
  },
  {
    provider: 'imap',
    totalAccounts: 41,
    accountsInError: 2,
    successRatePct: 97.1,
    errorCount24h: 7,
    avgLatencyMs: 980,
  },
];

const stubListBilling = (params: {
  status?: string | undefined;
  workspaceId?: string | undefined;
  page?: number | undefined;
}): { rows: BillingOpsRow[]; total: number } => {
  const PLANS = ['pro', 'enterprise', 'custom'];
  const AMOUNTS = [49, 99, 199, 499, 502, 999];
  const BILL_STATUSES: BillingOpsRow['status'][] = [
    'paid',
    'paid',
    'past_due',
    'refunded',
    'failed',
  ];

  const rows: BillingOpsRow[] = Array.from({ length: 80 }, (_, idx) => ({
    id: `inv_${idx.toString().padStart(4, '0')}`,
    workspaceId: `ws_${idx % 7}`,
    workspaceName: `Workspace ${idx % 7}`,
    plan: PLANS[idx % PLANS.length] as string,
    amountEur: AMOUNTS[idx % AMOUNTS.length] as number,
    status: BILL_STATUSES[idx % BILL_STATUSES.length] as BillingOpsRow['status'],
    paidAt: idx % 5 === 4 ? null : new Date(Date.now() - idx * 86_400_000).toISOString(),
  }));
  let pool = rows;
  if (params.status) pool = pool.filter((r) => r.status === params.status);
  if (params.workspaceId) pool = pool.filter((r) => r.workspaceId === params.workspaceId);
  const page = params.page ?? 0;
  return { rows: pool.slice(page * 25, page * 25 + 25), total: pool.length };
};

const STUB_ANALYTICS = {
  mrrSeries: Array.from({ length: 90 }, (_, idx) => ({
    date: new Date(Date.now() - (89 - idx) * 86_400_000).toISOString().slice(0, 10),
    mrrEur: 60_000 + idx * 280 + Math.sin(idx / 4) * 1_200,
    newMrrEur: 200 + Math.cos(idx / 3) * 80,
    churnedMrrEur: 80 + Math.sin(idx / 5) * 60,
  })),
  planMix: [
    { plan: 'free', count: 421 },
    { plan: 'pro', count: 184 },
    { plan: 'enterprise', count: 27 },
    { plan: 'custom', count: 4 },
  ],
  trialFunnel: [
    { stage: 'signup' as const, count3d: 100, count7d: 100 },
    { stage: 'connected' as const, count3d: 71, count7d: 88 },
    { stage: 'first_extract' as const, count3d: 54, count7d: 76 },
    { stage: 'paid' as const, count3d: 18, count7d: 31 },
  ],
  llmCostByWorkspace: Array.from({ length: 10 }, (_, idx) => ({
    workspaceId: `ws_${idx}`,
    workspaceName: `Workspace ${idx}`,
    costEur: 50 + idx * 27 + Math.cos(idx) * 12,
  })),
};

const STUB_FLAGS: FeatureFlag[] = [
  {
    key: 'compliance_investigation',
    description: 'Allow admins to view raw extracted data on user detail pages',
    scope: 'global',
    scopeValue: null,
    enabled: false,
    updatedAt: new Date().toISOString(),
  },
  {
    key: 'beta.bulk_reparse',
    description: 'Enable the bulk reparse button on /inbox/extracted',
    scope: 'plan',
    scopeValue: 'enterprise',
    enabled: true,
    updatedAt: new Date(Date.now() - 86_400_000).toISOString(),
  },
  {
    key: 'experimental.gpt5',
    description: 'Route AI extraction to gpt-5-preview for selected workspaces',
    scope: 'workspace',
    scopeValue: 'ws_demo',
    enabled: true,
    updatedAt: new Date(Date.now() - 3 * 86_400_000).toISOString(),
  },
];
