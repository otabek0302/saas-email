import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { EVENT_NAMES, type EventEnvelope } from '@promptlab/events';
import { AnalyticsRepository } from './repository.js';
import { ANALYTICS_SINK_EVENTS } from './events.js';

/**
 * S5 ANALYTICS-SERVICE — TASK-120 event sink.
 *
 * Subscribes to ANALYTICS_SINK_EVENTS and projects each one into the
 * appropriate analytics fact table. Materialized views aggregate from
 * those facts on a 15-minute cadence (see refresh.cron.ts).
 *
 * IMPORTANT: this sink is fire-and-forget. Errors are logged but never
 * propagated to the producer.
 *
 * Envelope-vs-raw-payload normalization
 * ─────────────────────────────────────
 * Producers in the app emit RAW payload objects (e.g. `{ userId }`),
 * not the fully-formed `EventEnvelope` that the analytics service
 * originally assumed. Treating raw payloads as envelopes meant
 * `env.event_name` was undefined and the switch fell through to the
 * `default` branch → fact tables stayed empty. We now mirror the
 * pattern from `audit/sinks.ts` and synthesize an envelope when the
 * incoming data is a raw payload.
 */

interface SignupPayload {
  userId: string;
  verified?: boolean;
}
interface SubscriptionPayload {
  workspaceId: string;
  mrrDeltaCents?: number;
}
interface SyncPayload {
  accountId: string;
  workspaceId: string;
  durationMs?: number;
}
interface ExtractionPayload {
  workspaceId: string;
  provider: string;
  costCents?: number;
  tokensIn?: number;
  tokensOut?: number;
}
interface ExportPayload {
  workspaceId: string;
  format: string;
}

@Injectable()
export class AnalyticsEventSinks implements OnModuleInit {
  private readonly logger = new Logger(AnalyticsEventSinks.name);

  constructor(
    private readonly repo: AnalyticsRepository,
    private readonly bus: EventEmitter2,
  ) {}

  onModuleInit(): void {
    for (const name of ANALYTICS_SINK_EVENTS) {
      this.bus.on(name, (data: unknown) => {
        // Fire-and-forget — analytics must never block the producer.
        // Accept both EventEnvelope-shaped data and raw payloads.
        void this.dispatch(name, data).catch((err) =>
          this.logger.error(
            `Analytics sink failed for ${name}: ${(err as Error).message}`,
          ),
        );
      });
    }
    this.logger.log(`Analytics sink subscribed to ${ANALYTICS_SINK_EVENTS.length} events`);
  }

  private async dispatch(eventName: string, data: unknown): Promise<void> {
    const env = this.toEnvelope(eventName, data);
    const occurredAt = new Date(env.occurred_at);

    switch (env.event_name) {
      case EVENT_NAMES.AUTH_USER_SIGNED_UP:
      case EVENT_NAMES.AUTH_EMAIL_VERIFIED: {
        const p = env.payload as SignupPayload;
        if (!p.userId) {
          this.logger.warn(`Analytics signup event missing userId for ${env.event_name}`);
          return;
        }
        await this.repo.writeSignupFact({
          userId: p.userId,
          occurredAt,
          verified: env.event_name === EVENT_NAMES.AUTH_EMAIL_VERIFIED,
        });
        return;
      }
      case EVENT_NAMES.SUBSCRIPTION_TRIAL_STARTED:
      case EVENT_NAMES.SUBSCRIPTION_TRIAL_EXTENDED:
      case EVENT_NAMES.SUBSCRIPTION_TRIAL_EXPIRED:
      case EVENT_NAMES.SUBSCRIPTION_UPGRADED:
      case EVENT_NAMES.SUBSCRIPTION_CANCELED: {
        const p = env.payload as SubscriptionPayload;
        if (!p.workspaceId) return;
        await this.repo.writeSubscriptionFact({
          workspaceId: p.workspaceId,
          action: env.event_name,
          occurredAt,
          mrrDeltaCents: p.mrrDeltaCents ?? 0,
        });
        return;
      }
      case EVENT_NAMES.ACCOUNT_SYNC_STARTED:
      case EVENT_NAMES.ACCOUNT_SYNC_COMPLETED:
      case EVENT_NAMES.ACCOUNT_SYNC_FAILED: {
        const p = env.payload as SyncPayload;
        if (!p.accountId || !p.workspaceId) return;
        await this.repo.writeSyncFact({
          accountId: p.accountId,
          workspaceId: p.workspaceId,
          action: env.event_name,
          occurredAt,
          durationMs: p.durationMs ?? null,
        });
        return;
      }
      case EVENT_NAMES.EXTRACTION_RUN_COMPLETED: {
        const p = env.payload as ExtractionPayload;
        if (!p.workspaceId) return;
        await this.repo.writeExtractionFact({
          workspaceId: p.workspaceId,
          provider: p.provider,
          occurredAt,
          costCents: p.costCents ?? 0,
          tokensIn: p.tokensIn ?? 0,
          tokensOut: p.tokensOut ?? 0,
        });
        return;
      }
      case EVENT_NAMES.EXPORT_CREATED:
      case EVENT_NAMES.EXPORT_DOWNLOADED: {
        const p = env.payload as ExportPayload;
        if (!p.workspaceId) return;
        await this.repo.writeExportFact({
          workspaceId: p.workspaceId,
          format: p.format,
          action: env.event_name,
          occurredAt,
        });
        return;
      }
      case EVENT_NAMES.WORKSPACE_CREATED:
        // TODO(TASK-112): write activation fact (workspace_created
        // joins signup → activation for funnel analysis).
        return;
      default:
        // Should be unreachable given the subscription list.
        this.logger.warn(`Unhandled analytics event: ${env.event_name}`);
    }
  }

  /**
   * Normalize incoming event data into an EventEnvelope. Producers that
   * emit raw payload objects get a synthesized envelope so the switch
   * on event_name works correctly. Mirrors the contract used by
   * `audit/sinks.ts`.
   */
  private toEnvelope(eventName: string, data: unknown): EventEnvelope {
    const obj = (data ?? {}) as Record<string, unknown>;
    if (typeof obj['event_name'] === 'string' && obj['actor'] && obj['subject']) {
      return obj as unknown as EventEnvelope;
    }
    const userId = (obj['userId'] ?? obj['user_id'] ?? obj['actorId']) as string | undefined;
    const workspaceId = (obj['workspaceId'] ?? obj['workspace_id']) as string | undefined;
    const targetId = (obj['targetId'] ?? obj['id'] ?? userId ?? workspaceId ?? '') as string;
    return {
      event_id: '',
      event_name: eventName as EventEnvelope['event_name'],
      version: 1,
      occurred_at: new Date().toISOString(),
      actor: { type: userId ? 'user' : 'system', id: userId ?? null },
      subject: { type: 'event', id: targetId },
      payload: obj,
    };
  }
}
