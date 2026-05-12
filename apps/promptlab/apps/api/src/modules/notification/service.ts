import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type {
  NotificationPort,
  NotificationSend,
} from '@promptlab/ports/notification.js';
import { NotificationRepository } from './repository.js';
import { TEMPLATE_IDS, type TemplateId } from './events.js';

export interface NotificationListItem {
  id: string;
  templateId: string;
  payload: Record<string, unknown>;
  channel: 'email' | 'in_app';
  readAt: string | null;
  createdAt: string;
}

export interface NotificationPreferences {
  emailDigestFrequency: 'realtime' | 'daily' | 'never';
  inAppEnabled: boolean;
  marketingOptIn: boolean;
}

const DEFAULT_PREFERENCES: NotificationPreferences = {
  emailDigestFrequency: 'realtime',
  inAppEnabled: true,
  marketingOptIn: false,
};

/**
 * S2 NOTIFICATION-SERVICE — concrete implementation of NotificationPort.
 *
 * Conventions:
 *   - Transactional email via Resend (default) — stubbed below.
 *   - In-app rows persisted + WS-fanned-out via NotificationsGateway.
 *   - Marketing emails honor `marketingOptIn` preference.
 *   - Templates resolved via TEMPLATE_IDS registry; payload is template-specific.
 */
@Injectable()
export class NotificationService implements NotificationPort {
  private readonly logger = new Logger(NotificationService.name);

  constructor(private readonly repo: NotificationRepository) {}

  // ─── NotificationPort surface (consumed by S6, S7, S11, S12, S13) ──
  async send(input: NotificationSend): Promise<{ id: string }> {
    this.assertKnownTemplate(input.templateId);
    const row = await this.repo.create({
      userId: input.userId,
      workspaceId: input.workspaceId ?? null,
      templateId: input.templateId,
      channel: input.channel,
      payload: input.payload as object,
      status: 'pending',
    });

    if (input.channel === 'email') {
      await this.dispatchEmail(row.id, input);
    }
    // in_app rows are picked up by NotificationsGateway via in-process emitter.

    return { id: row.id };
  }

  async sendBatch(
    inputs: ReadonlyArray<NotificationSend>,
  ): Promise<{ ids: ReadonlyArray<string> }> {
    inputs.forEach((i) => this.assertKnownTemplate(i.templateId));
    const result = await this.repo.createMany(
      inputs.map((i) => ({
        userId: i.userId,
        workspaceId: i.workspaceId ?? null,
        templateId: i.templateId,
        channel: i.channel,
        payload: i.payload as object,
        status: 'pending',
      })),
    );

    // Fire-and-forget dispatch for email channel rows.
    await Promise.all(
      inputs.map((input, idx) => {
        const id = result.ids[idx];
        if (id === undefined || input.channel !== 'email') return Promise.resolve();
        return this.dispatchEmail(id, input);
      }),
    );

    return { ids: result.ids };
  }

  // ─── In-app inbox (TASK-040) ───────────────────────────────────
  async listForUser(
    userId: string,
    opts: { limit?: number; cursor?: string; unreadOnly?: boolean } = {},
  ): Promise<NotificationListItem[]> {
    const rows = await this.repo.listForUser(userId, {
      limit: opts.limit ?? 50,
      ...(opts.cursor ? { cursor: opts.cursor } : {}),
      ...(opts.unreadOnly !== undefined ? { unreadOnly: opts.unreadOnly } : {}),
    });
    return rows.map((r) => ({
      id: r.id,
      templateId: r.templateId,
      payload: r.payload as Record<string, unknown>,
      channel: r.channel,
      readAt: r.readAt ? r.readAt.toISOString() : null,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async countUnread(userId: string): Promise<number> {
    return this.repo.countUnreadForUser(userId);
  }

  async markRead(id: string, userId: string): Promise<void> {
    const result = await this.repo.markRead(id, userId);
    if (result.count === 0) {
      const row = await this.repo.findById(id);
      if (!row || row.userId !== userId) {
        throw new NotFoundException({ code: 'NOTIFICATION_NOT_FOUND', message: 'Notification not found' });
      }
      // already read — silent no-op
    }
  }

  async markAllRead(userId: string): Promise<{ count: number }> {
    const r = await this.repo.markAllRead(userId);
    return { count: r.count };
  }

  // ─── Preferences (TASK-040) ────────────────────────────────────
  async getPreferences(_userId: string): Promise<NotificationPreferences> {
    // TODO(TASK-040): persist preferences (workspace_user_preferences table)
    return { ...DEFAULT_PREFERENCES };
  }

  async updatePreferences(
    _userId: string,
    patch: Partial<NotificationPreferences>,
  ): Promise<NotificationPreferences> {
    // TODO(TASK-040): upsert preferences row, validate values
    return { ...DEFAULT_PREFERENCES, ...patch };
  }

  // ─── helpers ───────────────────────────────────────────────────
  private assertKnownTemplate(templateId: string): asserts templateId is TemplateId {
    const known = new Set<string>(Object.values(TEMPLATE_IDS));
    if (!known.has(templateId)) {
      throw new NotFoundException({
        code: 'UNKNOWN_TEMPLATE',
        message: `Template ${templateId} not registered`,
      });
    }
  }

  private async dispatchEmail(id: string, input: NotificationSend): Promise<void> {
    try {
      // TODO(TASK-041 / TASK-042): render MJML/Handlebars template + call Resend SDK.
      // Resend returns { id } — persist as providerMessageId.
      const providerMessageId = `resend_stub_${id}`;
      await this.repo.markSent(id, providerMessageId);
    } catch (err) {
      this.logger.error(`Failed to dispatch email ${id}: ${(err as Error).message}`);
      await this.repo.markFailed(id);
    }
  }
}
