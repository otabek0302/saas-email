import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from './app.module.js';
import { verifyAccessToken, jwtConfigFromEnv } from './modules/identity/jwt.util.js';

async function bootstrap() {
  const adapter = new FastifyAdapter({ logger: false, trustProxy: true });

  // Decode Bearer JWT into x-user-id / x-user-email / x-session-id headers
  // so existing @Headers('x-user-id') decorators across controllers work.
  // Falls through silently on missing/invalid tokens — per-route guards
  // still return 401 UNAUTHENTICATED.
  const fastify = adapter.getInstance();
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

  const app = await NestFactory.create<NestFastifyApplication>(AppModule, adapter);

  app.setGlobalPrefix('api', { exclude: ['health', 'webhooks/(.*)'] });

  const port = Number(process.env.PORT ?? 4000);
  await app.listen(port, '0.0.0.0');

  // eslint-disable-next-line no-console
  console.log(`[promptlab/api] listening on :${port}`);
}

bootstrap().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('[promptlab/api] fatal:', err);
  process.exit(1);
});
