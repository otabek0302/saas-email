import { Test } from '@nestjs/testing';
import { ConnectorService } from './service.js';
import { ConnectorRepository } from './repository.js';
import { GmailAdapter } from './adapters/gmail.adapter.js';
import { MicrosoftGraphAdapter } from './adapters/microsoft-graph.adapter.js';
import { ImapAdapter } from './adapters/imap.adapter.js';
import { KmsAdapter } from './kms.adapter.js';
import { DisconnectService } from './disconnect.service.js';

describe('ConnectorService', () => {
  it('instantiates with mocked dependencies', async () => {
    const mockRepo: Partial<ConnectorRepository> = {
      findAccountById: jest.fn().mockResolvedValue(null),
      listAccountsForWorkspace: jest.fn().mockResolvedValue([]),
      countAccountsForWorkspace: jest.fn().mockResolvedValue(0),
    };
    const mockDisconnect: Partial<DisconnectService> = {
      revoke: jest.fn().mockResolvedValue(undefined),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        ConnectorService,
        { provide: ConnectorRepository, useValue: mockRepo },
        { provide: GmailAdapter, useValue: new GmailAdapter() },
        { provide: MicrosoftGraphAdapter, useValue: new MicrosoftGraphAdapter() },
        { provide: ImapAdapter, useValue: new ImapAdapter() },
        { provide: KmsAdapter, useValue: new KmsAdapter() },
        { provide: DisconnectService, useValue: mockDisconnect },
      ],
    }).compile();

    const service = moduleRef.get(ConnectorService);
    expect(service).toBeDefined();
    expect(await service.getAccount('00000000-0000-0000-0000-000000000000')).toBeNull();
    expect(await service.listForWorkspace('00000000-0000-0000-0000-000000000000')).toEqual([]);
  });
});
