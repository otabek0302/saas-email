/**
 * AuditPort — S4 AUDIT-SERVICE contract.
 * Universal sink: every domain event writes one audit row.
 * Read methods scoped by actor or workspace.
 */

export interface AuditWrite {
  workspaceId?: string;
  actorType: 'user' | 'system';
  actorId?: string;
  action: string;
  targetType: string;
  targetId?: string;
  ip?: string;
  userAgent?: string;
  payload?: Record<string, unknown>;
  retainUntil?: Date | null;
}

export interface AuditPort {
  write(entry: AuditWrite): Promise<{ id: string }>;
}
