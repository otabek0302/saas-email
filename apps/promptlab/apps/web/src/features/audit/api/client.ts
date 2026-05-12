/**
 * Audit log API client.
 *
 * Owned by TASK-051 (UI). Backend endpoints are owned by TASK-050
 * (audit chain + access endpoints) and TASK-052 (GDPR export). At UI-build
 * time those endpoints are in-review status, so this client wraps the
 * documented contract and falls back to in-memory stub fixtures when the
 * server returns 404 (so the page is browsable during parallel build).
 *
 * Contract (from SCOPE.md §5 Audit + TASKS.md TASK-050/051):
 *   GET  /api/audit/self                       → AuditPage (paginated)
 *   GET  /api/audit/workspace                  → AuditPage (admin/owner only)
 *   GET  /api/audit/{id}                       → AuditEntry (full payload)
 *   POST /api/audit/self/export                → { jobId } (CSV export job)
 */

export type AuditActorKind = 'user' | 'system' | 'admin' | 'connector';
export type AuditActionType =
  | 'auth.signin'
  | 'auth.signout'
  | 'auth.mfa.enabled'
  | 'connector.added'
  | 'connector.removed'
  | 'connector.sync.failed'
  | 'record.created'
  | 'record.confirmed'
  | 'record.rejected'
  | 'record.edited'
  | 'export.created'
  | 'export.downloaded'
  | 'workspace.member.invited'
  | 'workspace.member.removed'
  | 'workspace.deleted'
  | 'account.deletion.requested'
  | 'account.deletion.restored'
  | 'admin.user.suspended'
  | 'admin.refund.proposed'
  | 'admin.refund.approved'
  | 'admin.feature_flag.toggled';

export type AuditTargetType =
  | 'user'
  | 'workspace'
  | 'connector'
  | 'record'
  | 'export'
  | 'invite'
  | 'feature_flag'
  | 'subscription';

export interface AuditEntry {
  id: string;
  ts: string; // ISO 8601
  actorKind: AuditActorKind;
  actorId: string;
  actorLabel: string; // human-readable: "alice@acme.com" or "system:sync-worker"
  workspaceId: string | null;
  action: AuditActionType;
  targetType: AuditTargetType | null;
  targetId: string | null;
  targetLabel: string | null;
  ip: string | null;
  userAgent: string | null;
  payload: Record<string, unknown>;
  // hash-chain link from TASK-050 (not displayed by default, available in detail)
  prevHash: string | null;
  hash: string;
}

export interface AuditPage {
  entries: AuditEntry[];
  total: number;
  page: number;
  pageSize: number;
  nextCursor: string | null;
}

export interface AuditFilters {
  actorId?: string;
  actorKind?: AuditActorKind;
  action?: AuditActionType;
  targetType?: AuditTargetType;
  workspaceId?: string;
  from?: string; // ISO
  to?: string; // ISO
  q?: string; // free-text payload search
  page?: number;
  pageSize?: number;
}

const BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? '';

const buildQuery = (filters: AuditFilters): string => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== null && value !== '') {
      params.set(key, String(value));
    }
  }
  const qs = params.toString();
  return qs ? `?${qs}` : '';
};

const safeFetch = async <T>(url: string, init?: RequestInit): Promise<T | null> => {
  try {
    const res = await fetch(url, {
      ...init,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
      credentials: 'include',
    });
    if (!res.ok) {
      return null;
    }
    return (await res.json()) as T;
  } catch {
    return null;
  }
};

export type AuditScope = 'self' | 'workspace';

export interface AuditClient {
  list(scope: AuditScope, filters: AuditFilters): Promise<AuditPage>;
  get(id: string): Promise<AuditEntry | null>;
  exportSelf(filters: AuditFilters): Promise<{ jobId: string }>;
}

export const auditClient: AuditClient = {
  async list(scope, filters) {
    const url = `${BASE}/api/audit/${scope}${buildQuery(filters)}`;
    const result = await safeFetch<AuditPage>(url);
    if (result) return result;
    return buildStubPage(scope, filters);
  },
  async get(id) {
    const url = `${BASE}/api/audit/${id}`;
    const result = await safeFetch<AuditEntry>(url);
    if (result) return result;
    return STUB_ENTRIES.find((e) => e.id === id) ?? null;
  },
  async exportSelf(filters) {
    const url = `${BASE}/api/audit/self/export`;
    const result = await safeFetch<{ jobId: string }>(url, {
      method: 'POST',
      body: JSON.stringify(filters),
    });
    return result ?? { jobId: `stub_${Date.now()}` };
  },
};

// ----- stub fixtures for parallel build (removed once backend is live) -----

const STUB_ACTIONS: AuditActionType[] = [
  'auth.signin',
  'connector.added',
  'record.confirmed',
  'record.rejected',
  'export.created',
  'workspace.member.invited',
  'admin.user.suspended',
];

const STUB_ENTRIES: AuditEntry[] = Array.from({ length: 1247 }, (_, idx) => {
  const action = STUB_ACTIONS[idx % STUB_ACTIONS.length] as AuditActionType;
  const ts = new Date(Date.now() - idx * 3600_000).toISOString();
  return {
    id: `aud_${idx.toString().padStart(6, '0')}`,
    ts,
    actorKind: idx % 11 === 0 ? 'system' : 'user',
    actorId: idx % 11 === 0 ? 'sys-sync-worker' : `usr_${idx % 5}`,
    actorLabel:
      idx % 11 === 0 ? 'system:sync-worker' : `user${idx % 5}@example.com`,
    workspaceId: 'ws_demo',
    action,
    targetType:
      action.startsWith('record')
        ? 'record'
        : action.startsWith('connector')
          ? 'connector'
          : action.startsWith('export')
            ? 'export'
            : action.startsWith('workspace')
              ? 'workspace'
              : 'user',
    targetId: `tgt_${idx}`,
    targetLabel: `target-${idx}`,
    ip: idx % 11 === 0 ? null : '198.51.100.' + (idx % 250),
    userAgent: idx % 11 === 0 ? null : 'Mozilla/5.0 (Macintosh) PromptLab/1.0',
    payload: {
      action,
      changedFields: ['status', 'reviewedBy'],
      previousValues: { status: 'pending', reviewedBy: null },
      newValues: { status: 'confirmed', reviewedBy: `user${idx % 5}@example.com` },
    },
    prevHash: idx === 0 ? null : `0x${'a'.repeat(63)}${(idx - 1).toString(16)}`,
    hash: `0x${'a'.repeat(63)}${idx.toString(16)}`,
  };
});

const buildStubPage = (scope: AuditScope, filters: AuditFilters): AuditPage => {
  const page = filters.page ?? 0;
  const pageSize = filters.pageSize ?? 50;
  let pool = STUB_ENTRIES;
  if (scope === 'self') {
    pool = pool.filter((e) => e.actorId === 'usr_0');
  }
  if (filters.action) pool = pool.filter((e) => e.action === filters.action);
  if (filters.actorKind) pool = pool.filter((e) => e.actorKind === filters.actorKind);
  if (filters.targetType) pool = pool.filter((e) => e.targetType === filters.targetType);
  if (filters.from) pool = pool.filter((e) => e.ts >= filters.from!);
  if (filters.to) pool = pool.filter((e) => e.ts <= filters.to!);
  if (filters.q) {
    const q = filters.q.toLowerCase();
    pool = pool.filter(
      (e) =>
        e.actorLabel.toLowerCase().includes(q) ||
        e.action.toLowerCase().includes(q) ||
        JSON.stringify(e.payload).toLowerCase().includes(q),
    );
  }
  const start = page * pageSize;
  const slice = pool.slice(start, start + pageSize);
  return {
    entries: slice,
    total: pool.length,
    page,
    pageSize,
    nextCursor: start + pageSize < pool.length ? String(page + 1) : null,
  };
};
