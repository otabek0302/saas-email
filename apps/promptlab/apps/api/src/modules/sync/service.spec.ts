import { Test } from '@nestjs/testing';
import { SyncService } from './service.js';
import { SyncRepository } from './repository.js';
import { RawEmailRepository } from './raw-email.repository.js';

describe('SyncService', () => {
  it('instantiates and returns null for missing job', async () => {
    const mockRepo: Partial<SyncRepository> = {
      findJobById: jest.fn().mockResolvedValue(null),
      findLatestForAccount: jest.fn().mockResolvedValue(null),
      findLatestActiveForAccount: jest.fn().mockResolvedValue(null),
      listHistoryForAccount: jest.fn().mockResolvedValue([]),
      createJob: jest.fn().mockResolvedValue({ id: 'job-1' }),
      pauseActiveJobsForAccount: jest.fn().mockResolvedValue({ count: 0 }),
      resumePausedJobsForAccount: jest.fn().mockResolvedValue({ count: 0 }),
    };
    const mockRawEmailRepo: Partial<RawEmailRepository> = {
      findById: jest.fn().mockResolvedValue(null),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        SyncService,
        { provide: SyncRepository, useValue: mockRepo },
        { provide: RawEmailRepository, useValue: mockRawEmailRepo },
      ],
    }).compile();

    const service = moduleRef.get(SyncService);
    expect(service).toBeDefined();
    expect(await service.getJob('00000000-0000-0000-0000-000000000000')).toBeNull();
    expect(await service.getRawEmail('00000000-0000-0000-0000-000000000000')).toBeNull();

    const enqueued = await service.enqueueBackfill('account-1', 90);
    expect(enqueued.jobId).toBe('job-1');
  });
});
