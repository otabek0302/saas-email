import type { NotificationPort } from '@promptlab/ports/notification.js';
import { NotificationService } from '../service.js';

/**
 * Local in-process adapter — binds NotificationService → NotificationPort.
 *
 * Compose-root imports this when wiring sibling modules that depend on
 * the NotificationPort interface (e.g. S6 trial emails, S7 seat invites,
 * S11 needs-review push, S12 export-ready, S13 admin alerts).
 *
 * When S2 is extracted out of the monolith, swap this with a remote
 * HTTP/queue adapter at the same import path.
 */
export const localNotificationAdapter = (service: NotificationService): NotificationPort => ({
  send: (input) => service.send(input),
  sendBatch: (inputs) => service.sendBatch(inputs),
});

export const NOTIFICATION_PORT = Symbol.for('NotificationPort');
