import { Injectable, Logger } from '@nestjs/common';
import type {
  AccountSyncProgressPayload,
  AccountSyncStartedPayload,
  AccountSyncCompletedPayload,
  AccountSyncFailedPayload,
} from './events.js';

/**
 * S9 SYNC-SERVICE — WebSocket gateway for live sync progress.
 *
 * ROUTE: `ws://.../ws/sync/:accountId`
 *
 * MESSAGES (server → client):
 *   - sync.started    AccountSyncStartedPayload
 *   - sync.progress   AccountSyncProgressPayload (every batch, ~25 msgs)
 *   - sync.completed  AccountSyncCompletedPayload
 *   - sync.failed     AccountSyncFailedPayload
 *
 * AUTH:
 *   - Connection upgrade carries the same JWT as REST routes.
 *   - Workspace membership check on subscribe: user must be a member
 *     of the workspace that owns :accountId.
 *
 * SCALING:
 *   - In production we run multiple API instances; each holds a partial
 *     view of connected sockets. The EventBus (Redis pub/sub on Kafka
 *     extraction) fans out progress events to every instance so any
 *     subscribed socket sees them. For now the in-process EventEmitter
 *     handles the single-instance case.
 *
 * INTENTIONALLY NOT WIRED: NestJS @WebSocketGateway decorator + adapter
 * (ws or socket.io) added in TASK-072. The class below holds the
 * connection registry and broadcast API so the processors can call it
 * once wiring lands.
 */
@Injectable()
export class SyncGateway {
  private readonly logger = new Logger(SyncGateway.name);

  /** accountId → set of socket ids subscribed. */
  private readonly subscribers = new Map<string, Set<string>>();

  /**
   * TODO(TASK-072): replace this stub with a real @WebSocketGateway
   * connecting via @nestjs/platform-fastify + @fastify/websocket.
   * For now, processors call broadcast* methods directly via DI; the
   * EventBus subscriber will then push to subscribed sockets.
   */

  register(socketId: string, accountId: string): void {
    const set = this.subscribers.get(accountId) ?? new Set<string>();
    set.add(socketId);
    this.subscribers.set(accountId, set);
    this.logger.debug(`SyncGateway subscribe socket=${socketId} account=${accountId}`);
  }

  unregister(socketId: string, accountId: string): void {
    const set = this.subscribers.get(accountId);
    if (!set) return;
    set.delete(socketId);
    if (set.size === 0) this.subscribers.delete(accountId);
  }

  // ─── Broadcast API used by processors / event listeners ───────

  broadcastStarted(payload: AccountSyncStartedPayload): void {
    this.send(payload.accountId, 'sync.started', payload);
  }

  broadcastProgress(payload: AccountSyncProgressPayload): void {
    this.send(payload.accountId, 'sync.progress', payload);
  }

  broadcastCompleted(payload: AccountSyncCompletedPayload): void {
    this.send(payload.accountId, 'sync.completed', payload);
  }

  broadcastFailed(payload: AccountSyncFailedPayload): void {
    this.send(payload.accountId, 'sync.failed', payload);
  }

  private send(accountId: string, _eventName: string, _payload: unknown): void {
    const set = this.subscribers.get(accountId);
    if (!set || set.size === 0) return;
    // TODO(TASK-072): for each socketId in set → server.to(socketId).emit(eventName, payload)
    this.logger.debug(`SyncGateway broadcast (stub) account=${accountId} sockets=${set.size}`);
  }
}
