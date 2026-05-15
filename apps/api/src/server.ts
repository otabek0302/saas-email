import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from './app.module.js';
import { verifyAccessToken, jwtConfigFromEnv } from './modules/identity/jwt.util.js';
import { ApiErrorFilter } from './shared/api-error.filter.js';
import { PinoNestLogger } from './shared/pino-logger.service.js';
import { validateEnv } from './shared/env.validator.js';
import { registerRequestId } from './shared/request-id.js';

async function bootstrap() {
  // Fail fast on misconfigured envs in production. Dev mode still
  // tolerates empty oauth/email/llm providers so the worker quickstart
  // (`docker compose up -d`) keeps booting.
  validateEnv();

  const adapter = new FastifyAdapter({ logger: false, trustProxy: true });
  const fastify = adapter.getInstance();

  // Treat empty bodies as `{}` regardless of Content-Type. Fastify's
  // default JSON parser rejects empty bodies with "Body cannot be
  // empty when content-type is set to 'application/json'", which
  // breaks every POST that doesn't carry a payload (signout, refresh,
  // resend-verification, 2fa/enroll, etc.). Most browser fetch calls
  // pin Content-Type: application/json reflexively; tolerating no body
  // is the simplest cross-cutting fix.
  fastify.addContentTypeParser(
    'application/json',
    { parseAs: 'string' },
    (_req, body: string, done) => {
      const trimmed = typeof body === 'string' ? body.trim() : '';
      if (!trimmed) return done(null, {});
      try {
        done(null, JSON.parse(trimmed));
      } catch (err) {
        done(err as Error, undefined);
      }
    },
  );

  // x-request-id propagation (inbound → log context → outbound).
  // Runs first so downstream hooks see the canonical id.
  registerRequestId(fastify);

  // Decode Bearer JWT into x-user-id / x-user-email / x-session-id headers
  // so existing @Headers('x-user-id') decorators across controllers work.
  // Falls through silently on missing/invalid tokens — per-route guards
  // still return 401 UNAUTHENTICATED.
  fastify.addHook('onRequest', async (req) => {
    const auth = (req.headers['authorization'] as string | undefined) ?? '';
    if (!auth.startsWith('Bearer ')) return;
    const token = auth.slice('Bearer '.length).trim();
    try {
      const claims = verifyAccessToken(token, jwtConfigFromEnv());
      req.headers['x-user-id'] = claims.sub;
      req.headers['x-user-email'] = claims.email;
      req.headers['x-user-role'] = claims.role;
      req.headers['x-session-id'] = claims.jti;
      // Attach a typed user context for controllers that read req.user
      // directly (audit / admin). workspaceMemberships left empty —
      // route-level guards must hydrate if they need them.
      (req as unknown as { user: unknown }).user = {
        id: claims.sub,
        platformRole: claims.role === 'SUPER_ADMIN' ? 'super_admin' : 'user',
        workspaceMemberships: [],
      };
    } catch {
      // leave headers unset
    }
  });

  // `bodyParser: false` tells Nest NOT to re-register its default JSON
  // parser at init — ours (registered above) is already active and
  // tolerates empty bodies. Without this Nest collides with
  // `FST_ERR_CTP_ALREADY_PRESENT`.
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, adapter, {
    bodyParser: false,
    logger: new PinoNestLogger(),
  });

  // CORS allowlist — APP_URL is the canonical web origin, plus any extra
  // origins from CORS_ALLOWED_ORIGINS (comma-separated). Dev fallbacks
  // are merged so the worker quickstart still works without env tweaks.
  const appUrl = (process.env['APP_URL'] || 'http://localhost:3000').trim();
  const extraOrigins = (process.env['CORS_ALLOWED_ORIGINS'] ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const devOrigins =
    process.env['NODE_ENV'] === 'production'
      ? []
      : ['http://localhost:3000', 'http://localhost', 'http://127.0.0.1:3000'];
  const allowedOrigins = Array.from(new Set([appUrl, ...extraOrigins, ...devOrigins]));
  app.enableCors({
    origin: (origin, cb) => {
      // Same-origin / curl / server-side requests (no Origin header) are
      // allowed — they bypass browser CORS anyway and the allowlist is
      // about browser-issued requests.
      if (!origin) return cb(null, true);
      if (allowedOrigins.includes(origin)) return cb(null, true);
      return cb(new Error(`CORS: origin ${origin} not allowed`), false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Workspace-Id', 'X-Request-Id'],
    exposedHeaders: ['X-Request-Id'],
  });

  app.setGlobalPrefix('api', { exclude: ['health', 'webhooks/(.*)'] });

  // Global error envelope — wraps every thrown exception as
  //   { success: false, error: { code, message, details? } }
  // so the web client's `payload.error.code` access always works.
  app.useGlobalFilters(new ApiErrorFilter());

  const port = Number(process.env['PORT'] ?? 4000);
  await app.listen(port, '0.0.0.0');

  new Logger('Bootstrap').log(`promptlab/api listening on :${port}`);
}

bootstrap().catch((err) => {
  // Bootstrap-time errors happen before the Nest logger is wired —
  // fall back to stderr so docker compose still surfaces them.
  // eslint-disable-next-line no-console
  console.error('[promptlab/api] fatal:', err);
  process.exit(1);
});
