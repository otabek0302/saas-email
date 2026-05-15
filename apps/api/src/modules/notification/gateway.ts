import { Injectable, Logger } from '@nestjs/common';

/**
 * S2 NOTIFICATION-SERVICE — WebSocket gateway stub.
 *
 * Route: `WS /ws/notifications`.
 *
 * TODO(prod): wire @nestjs/websockets + Fastify-compatible adapter
 * (e.g. @fastify/websocket). Listen for NOTIFICATION_CREATED in-process
 * events and fan out to authenticated user sockets keyed by userId.
 *
 * On connect:
 *   1. Authenticate via signed JWT in query / cookie
 *   2. Track socket per userId in an in-memory Map<userId, Set<Socket>>
 *
 * On NOTIFICATION_CREATED event:
 *   Look up the userId, emit `{type: 'notification', data: {...}}`
 *   to each open socket. No-op if user has zero sockets connected.
 *
 * On disconnect: prune the userId entry.
 *
 * Horizontal scaling: when promoted to Kafka, swap the in-process bus
 * for Redis Pub/Sub so multiple api instances fan out correctly.
 */
@Injectable()
export class NotificationsGateway {
  private readonly logger = new Logger(NotificationsGateway.name);

  // TODO(prod): full WS implementation — see file header.
  // private readonly sockets = new Map<string, Set<WebSocket>>();
  // handleConnection(socket: WebSocket, req: IncomingMessage) { ... }
  // handleDisconnect(socket: WebSocket) { ... }
  // pushToUser(userId: string, payload: unknown) { ... }
}
