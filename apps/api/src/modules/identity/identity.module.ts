import { Module } from '@nestjs/common';
import { AuthController, MeController } from './handlers.js';
import { IdentityRepository } from './repository.js';
import { IdentityService } from './service.js';
import { TotpService } from './totp.service.js';
import { KmsAdapter } from './kms.adapter.js';
import { IDENTITY_PORT, localIdentityAdapter } from './adapters/local.js';
import { NotificationModule } from '../notification/notification.module.js';

/**
 * S1 IDENTITY-SERVICE — NestJS module.
 *
 * Exports:
 *   - IdentityService: bound directly (within-module use)
 *   - IDENTITY_PORT: bound via local adapter for sibling modules that
 *     should depend on the IdentityPort interface, not the class.
 */
@Module({
  imports: [NotificationModule],
  controllers: [AuthController, MeController],
  providers: [
    IdentityRepository,
    IdentityService,
    TotpService,
    KmsAdapter,
    {
      provide: IDENTITY_PORT,
      useFactory: (svc: IdentityService) => localIdentityAdapter(svc),
      inject: [IdentityService],
    },
  ],
  exports: [IdentityService, TotpService, IDENTITY_PORT],
})
export class IdentityModule {}
