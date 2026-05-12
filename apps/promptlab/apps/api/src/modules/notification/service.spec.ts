import { Test } from '@nestjs/testing';
import { NotificationService } from './service.js';
import { NotificationRepository } from './repository.js';

describe('NotificationService', () => {
  it('instantiates with a mocked repository', async () => {
    const mockRepo: Partial<NotificationRepository> = {
      countUnreadForUser: jest.fn().mockResolvedValue(0),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        NotificationService,
        { provide: NotificationRepository, useValue: mockRepo },
      ],
    }).compile();

    const service = moduleRef.get(NotificationService);
    expect(service).toBeDefined();
    expect(await service.countUnread('00000000-0000-0000-0000-000000000000')).toBe(0);
  });
});
