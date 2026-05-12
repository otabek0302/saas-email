import { AuditService } from './service.js';
import { AuditRepository } from './repository.js';
import { EVENT_NAMES } from '@promptlab/events';

describe('AuditService', () => {
  let repo: jest.Mocked<AuditRepository>;
  let service: AuditService;

  beforeEach(() => {
    repo = {
      insert: jest.fn().mockResolvedValue({ id: 'audit-1' }),
      listForActor: jest.fn().mockResolvedValue([]),
      listForWorkspace: jest.fn().mockResolvedValue([]),
      streamForActor: jest.fn(),
    } as unknown as jest.Mocked<AuditRepository>;
    service = new AuditService(repo);
  });

  it('writes a row with default 2y retention for routine events', async () => {
    await service.write({
      actorType: 'user',
      actorId: 'user-1',
      action: 'workspace.seat.added',
      targetType: 'workspace',
      targetId: 'ws-1',
    });
    const call = repo.insert.mock.calls[0]?.[0];
    expect(call).toBeDefined();
    expect(call?.retainUntil).toBeInstanceOf(Date);
  });

  it('writes tombstone with null retain_until', async () => {
    await service.write({
      actorType: 'user',
      actorId: 'user-1',
      action: EVENT_NAMES.WORKSPACE_DELETED,
      targetType: 'workspace',
      targetId: 'ws-1',
    });
    const call = repo.insert.mock.calls[0]?.[0];
    expect(call?.retainUntil).toBeNull();
  });

  it('emits meta-audit when SUPER_ADMIN reads workspace audit', async () => {
    await service.listWorkspace(
      'ws-1',
      'super-admin-1',
      {},
      { isCrossWorkspaceAdmin: true, ip: '1.1.1.1', userAgent: 'jest' },
    );
    const calls = repo.insert.mock.calls.map((c) => c[0]);
    expect(calls.some((c) => c.action === 'audit.read.super_admin')).toBe(true);
  });

  it('does NOT emit meta-audit when owner/admin reads own workspace', async () => {
    await service.listWorkspace(
      'ws-1',
      'owner-1',
      {},
      { isCrossWorkspaceAdmin: false },
    );
    expect(repo.insert).not.toHaveBeenCalled();
  });
});
