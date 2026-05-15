import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import type { ApiSuccess } from '@promptlab/types';
import { SyncService } from './service.js';
import { verifyAccessToken, jwtConfigFromEnv } from '../identity/jwt.util.js';

/**
 * S9 SYNC-SERVICE — REST handlers.
 *
 * Route prefix `/api` added globally by main.ts.
 *
 * Manual-only contract: `POST :id/sync/trigger` is the single entry point
 * for starting a sync. No WebSocket live updates, no incremental cron —
 * progress is polled via `GET :id/sync` from the web side.
 *
 * Auth is handled globally via the onRequest hook (Bearer JWT → x-user-id).
 * A NestJS-level AuthGuard + workspace membership guard is still pending.
 */
@Controller('accounts')
export class SyncController {
  constructor(private readonly sync: SyncService) {}

  @Get(':id/sync')
  async current(@Param('id') accountId: string) {
    const job = await this.sync.getLatestJobForAccount(accountId);
    return ok(job);
  }

  @Get(':id/sync/history')
  async history(
    @Param('id') accountId: string,
    @Query('limit') limit?: string,
  ) {
    const parsed = limit ? Math.min(Math.max(Number(limit), 1), 200) : 50;
    const jobs = await this.sync.getHistoryForAccount(accountId, parsed);
    return ok(jobs);
  }

  @Get(':id/sync-events')
  async syncEventsAlias(
    @Param('id') accountId: string,
    @Query('limit') limit?: string,
  ) {
    const parsed = limit ? Math.min(Math.max(Number(limit), 1), 200) : 50;
    const jobs = await this.sync.getHistoryForAccount(accountId, parsed);
    return ok(jobs);
  }

  @Post(':id/sync/trigger')
  @HttpCode(202)
  async trigger(
    @Param('id') accountId: string,
    @Req() req: FastifyRequest,
    @Body() body: { periodDays?: number } = {},
  ) {
    // Auth required — exception thrown if missing.
    readUserId(req);
    const periodRaw = body.periodDays;
    if (periodRaw !== 30 && periodRaw !== 90 && periodRaw !== 180) {
      throw new BadRequestException({
        code: 'INVALID_PERIOD',
        message: 'periodDays is required and must be 30, 90 or 180',
      });
    }
    const result = await this.sync.triggerManualSync(accountId, {
      periodDays: periodRaw as 30 | 90 | 180,
    });
    return ok(result);
  }
}

// ─── helpers ──────────────────────────────────────────────────────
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
