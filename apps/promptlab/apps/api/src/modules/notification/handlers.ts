import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import type { ApiSuccess } from '@promptlab/types';
import { NotificationService, type NotificationPreferences } from './service.js';
import { verifyAccessToken, jwtConfigFromEnv } from '../identity/jwt.util.js';

/**
 * S2 NOTIFICATION-SERVICE — REST handlers.
 *
 * Route prefix is added by main.ts (`app.setGlobalPrefix('api')`).
 *
 * TODO(TASK-040): rate-limit guard on POST + use real AuthGuard.
 */
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationService) {}

  @Get()
  async list(
    @Req() req: FastifyRequest,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
    @Query('unreadOnly') unreadOnly?: string,
  ) {
    const userId = readUserId(req);
    const parsedLimit = limit ? Math.min(100, Math.max(1, parseInt(limit, 10) || 50)) : 50;
    const items = await this.notifications.listForUser(userId, {
      limit: parsedLimit,
      ...(cursor ? { cursor } : {}),
      unreadOnly: unreadOnly === 'true',
    });
    const unreadCount = await this.notifications.countUnread(userId);
    return ok({ items, unreadCount });
  }

  @Post(':id/read')
  @HttpCode(204)
  async markRead(@Param('id', new ParseUUIDPipe()) id: string, @Req() req: FastifyRequest) {
    const userId = readUserId(req);
    await this.notifications.markRead(id, userId);
    return ok({});
  }

  @Post('read-all')
  @HttpCode(200)
  async markAllRead(@Req() req: FastifyRequest) {
    const userId = readUserId(req);
    const result = await this.notifications.markAllRead(userId);
    return ok(result);
  }
}

@Controller('notifications/preferences')
export class NotificationPreferencesController {
  constructor(private readonly notifications: NotificationService) {}

  @Get()
  async get(@Req() req: FastifyRequest) {
    const userId = readUserId(req);
    const prefs = await this.notifications.getPreferences(userId);
    return ok(prefs);
  }

  @Patch()
  async update(
    @Req() req: FastifyRequest,
    @Body() body: Partial<NotificationPreferences>,
  ) {
    const userId = readUserId(req);
    const prefs = await this.notifications.updatePreferences(userId, body);
    return ok(prefs);
  }
}

// ─── helpers ─────────────────────────────────────────────────────
function ok<T>(data: T): ApiSuccess<T> {
  return { success: true, data };
}

function readUserId(req: FastifyRequest): string {
  const authHeader = (req.headers['authorization'] as string | undefined) ?? '';
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    try {
      const claims = verifyAccessToken(token, jwtConfigFromEnv());
      return claims.sub;
    } catch {
      throw new UnauthorizedException({ code: 'UNAUTHENTICATED', message: 'Authentication required' });
    }
  }
  if (process.env['NODE_ENV'] !== 'production') {
    const value = (req.headers['x-user-id'] as string | undefined) ?? '';
    if (value) return value;
  }
  throw new UnauthorizedException({ code: 'UNAUTHENTICATED', message: 'Authentication required' });
}
