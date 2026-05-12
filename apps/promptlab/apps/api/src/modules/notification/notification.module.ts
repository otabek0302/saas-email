import { Module } from '@nestjs/common';
import {
  NotificationsController,
  NotificationPreferencesController,
} from './handlers.js';
import { NotificationRepository } from './repository.js';
import { NotificationService } from './service.js';
import { NotificationsGateway } from './gateway.js';
import { NOTIFICATION_PORT, localNotificationAdapter } from './adapters/local.js';

/**
 * S2 NOTIFICATION-SERVICE — NestJS module.
 *
 * Exports:
 *   - NotificationService: bound directly (within-module use)
 *   - NOTIFICATION_PORT: bound via local adapter for sibling modules
 *     that should depend on the NotificationPort interface, not the
 *     class.
 */
@Module({
  controllers: [NotificationsController, NotificationPreferencesController],
  providers: [
    NotificationRepository,
    NotificationService,
    NotificationsGateway,
    {
      provide: NOTIFICATION_PORT,
      useFactory: (svc: NotificationService) => localNotificationAdapter(svc),
      inject: [NotificationService],
    },
  ],
  exports: [NotificationService, NOTIFICATION_PORT],
})
export class NotificationModule {}
