/**
 * NotificationPort — S2 NOTIFICATION-SERVICE contract.
 * Consumed by S6 (trial emails), S7 (invite emails), S11 (needs-review push),
 * S12 (export ready), S13 (admin alerts).
 */

export type NotificationChannel = 'email' | 'in_app';

export interface NotificationSend {
  userId: string;
  workspaceId?: string;
  templateId: string;
  channel: NotificationChannel;
  payload: Record<string, unknown>;
}

export interface NotificationPort {
  send(input: NotificationSend): Promise<{ id: string }>;
  sendBatch(inputs: ReadonlyArray<NotificationSend>): Promise<{ ids: ReadonlyArray<string> }>;
}
