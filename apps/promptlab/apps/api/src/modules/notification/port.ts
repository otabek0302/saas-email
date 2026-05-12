/**
 * S2 NOTIFICATION-SERVICE — port re-export.
 *
 * Other modules import from `@promptlab/ports` directly. This file
 * re-exports for adapter wiring so compose-root can bind the concrete
 * NotificationService → NotificationPort.
 */
export type {
  NotificationPort,
  NotificationSend,
  NotificationChannel,
} from '@promptlab/ports/notification.js';
