import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { EventEnvelope } from '@promptlab/events';
import { AUDIT_SINK_EVENTS } from './events.js';
import { AuditService } from './service.js';

/**
 * S4 AUDIT-SERVICE — universal sink subscribers.
 *
 * Every event in `AUDIT_SINK_EVENTS` is mirrored as one append-only
 * row in `audit_events`. The shared EventEmitter (in-process) will be
 * promoted to a Kafka consumer in the first extraction step — but
 * the subscription wiring stays identical on this side of the port.
 *
 * Mapping rules:
 *   - workspace_id   ← envelope.subject if subject.type === 'workspace',
 *                      else payload.workspaceId, else null
 *   - actor_type     ← envelope.actor.type
 *   - actor_id       ← envelope.actor.id (may be null for system events)
 *   - action         ← envelope.event_name
 *   - target_type    ← envelope.subject.type
 *   - target_id      ← envelope.subject.id
 *   - payload        ← envelope.payload (verbatim, no PII redaction here)
 */
@Injectable()
export class AuditEventSinks implements OnModuleInit {
  private readonly logger = new Logger(AuditEventSinks.name);

  constructor(
    private readonly audit: AuditService,
    private readonly bus: EventEmitter2,
  ) {}

  onModuleInit(): void {
    for (const name of AUDIT_SINK_EVENTS) {
      this.bus.on(name, (data: unknown) => {
        // Fire-and-forget: audit must never block the producer.
        // Accept both EventEnvelope-shaped data and raw payloads —
        // current producers emit raw payloads.
        void this.handle(name, data).catch((err) => {
          this.logger.error(
            `Audit sink failed for event ${name}: ${(err as Error).message}`,
          );
        });
      });
    }
    this.logger.log(`Audit sink subscribed to ${AUDIT_SINK_EVENTS.length} events`);
  }

  private async handle(eventName: string, data: unknown): Promise<void> {
    // Detect envelope shape vs raw payload.
    const env = this.toEnvelope(eventName, data);
    const workspaceId = this.resolveWorkspaceId(env);

    await this.audit.write({
      ...(workspaceId ? { workspaceId } : {}),
      actorType: env.actor.type,
      ...(env.actor.id ? { actorId: env.actor.id } : {}),
      action: env.event_name,
      targetType: env.subject.type,
      ...(env.subject.id ? { targetId: env.subject.id } : {}),
      payload: (env.payload ?? {}) as Record<string, unknown>,
    });
  }

  /**
   * Normalize incoming event data into an EventEnvelope. Producers that
   * emit raw payload objects get a synthesized envelope using best-effort
   * field inference (userId → actor.id, workspaceId → subject.id).
   */
  private toEnvelope(eventName: string, data: unknown): EventEnvelope {
    const obj = (data ?? {}) as Record<string, unknown>;
    // Already an envelope?
    if (typeof obj['event_name'] === 'string' && obj['actor'] && obj['subject']) {
      return obj as unknown as EventEnvelope;
    }
    // Synthesize envelope from raw payload.
    const userId = (obj['userId'] ?? obj['user_id'] ?? obj['actorId']) as string | undefined;
    const workspaceId = (obj['workspaceId'] ?? obj['workspace_id']) as string | undefined;
    const targetId = (obj['targetId'] ?? obj['id'] ?? userId ?? workspaceId ?? '') as string;
    const targetType = this.inferTargetType(eventName);
    return {
      event_id: '',
      event_name: eventName as EventEnvelope['event_name'],
      version: 1,
      occurred_at: new Date().toISOString(),
      actor: { type: userId ? 'user' : 'system', id: userId ?? null },
      subject: { type: targetType, id: targetId },
      payload: obj,
    };
  }

  private inferTargetType(eventName: string): string {
    if (eventName.startsWith('auth.') || eventName.startsWith('user.')) return 'user';
    if (eventName.startsWith('workspace.')) return 'workspace';
    if (eventName.startsWith('subscription.') || eventName.startsWith('payment.')) return 'subscription';
    if (eventName.startsWith('account.') || eventName.startsWith('connector.')) return 'email_account';
    if (eventName.startsWith('export.')) return 'export';
    if (eventName.startsWith('extraction.') || eventName.startsWith('record.')) return 'extracted_record';
    if (eventName.startsWith('notification.')) return 'notification';
    return 'event';
  }

  private resolveWorkspaceId(env: EventEnvelope): string | undefined {
    if (env.subject.type === 'workspace') return env.subject.id;
    const payload = env.payload as { workspaceId?: string } | undefined;
    return payload?.workspaceId;
  }
}
