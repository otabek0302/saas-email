import { Test } from '@nestjs/testing';
import { IdentityService } from './service.js';
import { IdentityRepository } from './repository.js';

describe('IdentityService', () => {
  it('instantiates with a mocked repository', async () => {
    const mockRepo: Partial<IdentityRepository> = {
      findUserById: jest.fn().mockResolvedValue(null),
      findUserByEmail: jest.fn().mockResolvedValue(null),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        IdentityService,
        { provide: IdentityRepository, useValue: mockRepo },
      ],
    }).compile();

    const service = moduleRef.get(IdentityService);
    expect(service).toBeDefined();
    expect(await service.exists('00000000-0000-0000-0000-000000000000')).toBe(false);
  });
});
