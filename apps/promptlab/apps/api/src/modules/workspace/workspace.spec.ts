import { Test } from '@nestjs/testing';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { WorkspaceService } from './service.js';
import { WorkspaceRepository } from './repository.js';
import { InviteService } from './invite.service.js';
import { PrismaService } from '../../database/prisma.service.js';

/**
 * Smoke test — boots the providers without DB to confirm DI graph
 * is structurally valid. Full integration tests added by TASK-020/021/022.
 */
describe('WorkspaceModule wiring', () => {
  it('instantiates WorkspaceService + InviteService', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [EventEmitterModule.forRoot()],
      providers: [
        WorkspaceRepository,
        WorkspaceService,
        InviteService,
        { provide: PrismaService, useValue: {} },
      ],
    }).compile();

    expect(moduleRef.get(WorkspaceService)).toBeDefined();
    expect(moduleRef.get(InviteService)).toBeDefined();
  });
});
