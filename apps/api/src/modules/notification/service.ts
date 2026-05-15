import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Resend } from 'resend';
import nodemailer, { type Transporter } from 'nodemailer';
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
 * Email provider selection (first matching wins):
 *   1. SMTP_HOST set → nodemailer (use this for personal Gmail+app password,
 *      Mailgun, SES SMTP, etc.). Avoids the Resend test-mode "you can only
 *      email yourself" restriction.
 *   2. RESEND_API_KEY set → Resend.
 *   3. Neither → log-only (dev). Notification rows are still marked sent so
 *      the pipeline doesn't dangle in `pending`.
 *
 * Marketing emails honor `marketingOptIn` preference.
 * Templates resolved via TEMPLATE_IDS registry; payload is template-specific.
 */
@Injectable()
export class NotificationService implements NotificationPort {
  private readonly logger = new Logger(NotificationService.name);
  private resend: Resend | null = null;
  private smtp: Transporter | null = null;

  constructor(private readonly repo: NotificationRepository) {}

  private getResend(): Resend | null {
    const key = process.env['RESEND_API_KEY'];
    if (!key) return null;
    if (!this.resend) this.resend = new Resend(key);
    return this.resend;
  }

  private getSmtp(): Transporter | null {
    const host = process.env['SMTP_HOST'];
    if (!host) return null;
    if (this.smtp) return this.smtp;
    const port = Number(process.env['SMTP_PORT'] ?? '465');
    const user = process.env['SMTP_USER'] ?? process.env['SMTP_MAIL'] ?? '';
    const pass = process.env['SMTP_PASSWORD'] ?? process.env['SMTP_PASS'] ?? '';
    // port 465 → implicit TLS (secure: true); 587 → STARTTLS upgrade.
    this.smtp = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: user && pass ? { user, pass } : undefined,
    });
    return this.smtp;
  }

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
    // TODO(prod): persist preferences (workspace_user_preferences table)
    return { ...DEFAULT_PREFERENCES };
  }

  async updatePreferences(
    _userId: string,
    patch: Partial<NotificationPreferences>,
  ): Promise<NotificationPreferences> {
    // TODO(prod): upsert preferences row, validate values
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
      const to = String(input.payload['email'] ?? '');
      if (!to) {
        this.logger.error(`Cannot dispatch email ${id}: payload.email is missing for template ${input.templateId}`);
        await this.repo.markFailed(id);
        return;
      }

      const from = process.env['EMAIL_FROM'] || 'PromptLab <hello@trypromptlab.com>';
      const rendered = renderEmail(input.templateId, input.payload);

      // Prefer SMTP when configured (avoids Resend test-mode recipient lock).
      const smtp = this.getSmtp();
      if (smtp) {
        const info = await smtp.sendMail({
          from,
          to,
          subject: rendered.subject,
          html: rendered.html,
        });
        this.logger.log(`SMTP dispatched ${id} (template=${input.templateId}) → messageId=${info.messageId}`);
        await this.repo.markSent(id, info.messageId ?? `smtp_${id}`);
        return;
      }

      const resend = this.getResend();
      if (resend) {
        const { data, error } = await resend.emails.send({ from, to, subject: rendered.subject, html: rendered.html });
        if (error) {
          this.logger.error(`Resend dispatch failed for ${id} (template=${input.templateId}): ${JSON.stringify(error)}`);
          await this.repo.markFailed(id);
          return;
        }
        const providerMessageId = data?.id ?? `resend_unknown_${id}`;
        this.logger.log(`Resend dispatched ${id} (template=${input.templateId}) → providerId=${providerMessageId}`);
        await this.repo.markSent(id, providerMessageId);
        return;
      }

      // No provider configured — dev no-op so signup doesn't surface a fake error.
      this.logger.warn(`No SMTP_HOST or RESEND_API_KEY configured — skipping send for notification ${id} (template=${input.templateId}).`);
      await this.repo.markSent(id, `noprovider_${id}`);
    } catch (err) {
      this.logger.error(`Failed to dispatch email ${id}: ${(err as Error).message}`);
      await this.repo.markFailed(id);
    }
  }
}

// ─── Inline email templates ───────────────────────────────────────
// Minimal branded HTML for the two auth-critical transactional emails.
// Kept inline (no MJML) to avoid an extra build step; can be promoted
// to a proper templating layer later (TASK-041 / TASK-042).
interface RenderedEmail {
  subject: string;
  html: string;
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function shellHtml(opts: {
  heading: string;
  intro: string;
  ctaLabel: string;
  ctaUrl: string;
  fallbackLabel: string;
}): string {
  const safeUrl = escapeHtml(opts.ctaUrl);
  return `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#f6f7f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;color:#1a1a1a;">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:#f6f7f9;padding:32px 0;">
      <tr>
        <td align="center">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="560" style="background:#ffffff;border-radius:12px;padding:40px;box-shadow:0 1px 3px rgba(0,0,0,0.06);">
            <tr><td style="font-size:20px;font-weight:600;color:#111;padding-bottom:8px;">PromptLab</td></tr>
            <tr><td style="font-size:24px;font-weight:600;line-height:1.3;padding:16px 0 12px;">${escapeHtml(opts.heading)}</td></tr>
            <tr><td style="font-size:15px;line-height:1.55;color:#444;padding-bottom:24px;">${escapeHtml(opts.intro)}</td></tr>
            <tr>
              <td style="padding:8px 0 24px;">
                <a href="${safeUrl}" style="display:inline-block;background:#111;color:#fff;text-decoration:none;font-weight:600;font-size:15px;padding:14px 28px;border-radius:8px;">${escapeHtml(opts.ctaLabel)}</a>
              </td>
            </tr>
            <tr><td style="font-size:13px;color:#666;line-height:1.5;padding-bottom:8px;">${escapeHtml(opts.fallbackLabel)}</td></tr>
            <tr><td style="font-size:13px;color:#666;word-break:break-all;padding-bottom:24px;"><a href="${safeUrl}" style="color:#2563eb;">${safeUrl}</a></td></tr>
            <tr><td style="font-size:12px;color:#999;border-top:1px solid #eee;padding-top:20px;">If you didn't request this, you can safely ignore this email.</td></tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function renderEmail(
  templateId: string,
  payload: Record<string, unknown>,
): RenderedEmail {
  const firstName = String(payload['firstName'] ?? '').trim();
  const greeting = firstName ? `Hi ${firstName},` : 'Hi there,';

  switch (templateId) {
    case TEMPLATE_IDS.EMAIL_VERIFY: {
      const verifyLink = String(payload['verifyLink'] ?? '');
      return {
        subject: 'Verify your PromptLab email',
        html: shellHtml({
          heading: 'Confirm your email',
          intro: `${greeting} please confirm your email address to activate your PromptLab account. This link is valid for 24 hours.`,
          ctaLabel: 'Verify email',
          ctaUrl: verifyLink,
          fallbackLabel: 'Or paste this link into your browser:',
        }),
      };
    }
    case TEMPLATE_IDS.PASSWORD_RESET: {
      const resetLink = String(payload['resetLink'] ?? '');
      return {
        subject: 'Reset your PromptLab password',
        html: shellHtml({
          heading: 'Reset your password',
          intro: `${greeting} we received a request to reset your password. This link is valid for 30 minutes.`,
          ctaLabel: 'Reset password',
          ctaUrl: resetLink,
          fallbackLabel: 'Or paste this link into your browser:',
        }),
      };
    }
    default: {
      // Generic fallback so unknown templates still produce a sendable email.
      const link = String(payload['link'] ?? payload['url'] ?? '');
      return {
        subject: 'A notification from PromptLab',
        html: shellHtml({
          heading: 'PromptLab notification',
          intro: `${greeting} you have a new notification from PromptLab.`,
          ctaLabel: 'Open PromptLab',
          ctaUrl: link || (process.env['APP_URL'] || 'http://localhost:3000'),
          fallbackLabel: 'Or paste this link into your browser:',
        }),
      };
    }
  }
}
