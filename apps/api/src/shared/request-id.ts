import { randomUUID } from 'node:crypto';

/**
 * Minimal shape of a Fastify instance we need for hook registration.
 * Typed loose intentionally — `@nestjs/platform-fastify`'s adapter exposes
 * a slightly different generic instantiation than the bare `fastify`
 * package, so leaning on the structural subset keeps both happy.
 */
interface FastifyLike {
  addHook(
    event: 'onRequest',
    handler: (
      req: { headers: Record<string, string | string[] | undefined>; id?: string },
      reply: { header: (name: string, value: string) => unknown },
    ) => Promise<void> | void,
  ): unknown;
}

/**
 * Request ID propagation.
 *
 * Reads `x-request-id` from the incoming request, falling back to a fresh
 * UUID v4. Stashes the value on `req.id` for downstream consumers and
 * echoes it on the response so callers can correlate logs end-to-end.
 *
 * Lightweight, dependency-free — runs as a Fastify onRequest hook so it
 * applies to every route uniformly (including /health and /webhooks).
 */
export function registerRequestId(fastify: FastifyLike): void {
  fastify.addHook('onRequest', async (req, reply) => {
    const raw = req.headers['x-request-id'];
    const incoming = (Array.isArray(raw) ? raw[0] : raw)?.trim();
    const requestId =
      incoming && incoming.length > 0 && incoming.length <= 128 ? incoming : randomUUID();
    // Fastify already exposes `req.id`; we override only if the caller sent
    // a header so multi-hop request IDs survive proxies.
    if (incoming) {
      req.id = requestId;
    }
    req.headers['x-request-id'] = requestId;
    reply.header('x-request-id', requestId);
  });
}
