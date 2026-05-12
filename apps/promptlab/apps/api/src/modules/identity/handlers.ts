import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import type { ApiSuccess } from '@promptlab/types';
import { IdentityService } from './service.js';
import { TotpService } from './totp.service.js';
import { verifyAccessToken, jwtConfigFromEnv } from './jwt.util.js';

/**
 * S1 IDENTITY-SERVICE — REST handlers.
 *
 * Route prefix is added by main.ts (`app.setGlobalPrefix('api')`).
 *
 * TODO(TASK-010): rate-limit guard on all POST routes.
 * TODO(TASK-012): 2FA guard on sensitive actions (password change, account delete).
 */
@Controller('auth')
export class AuthController {
  constructor(
    private readonly identity: IdentityService,
    private readonly totp: TotpService,
  ) {}

  // ─── core auth ─────────────────────────────────────────────────
  @Post('signup')
  async signup(@Body() body: { email: string; password: string; language?: string }) {
    const result = await this.identity.signup(body);
    return ok(result);
  }

  @Post('signin')
  @HttpCode(200)
  async signin(@Body() body: { email: string; password: string }) {
    const result = await this.identity.signin(body);
    return ok(result);
  }

  @Post('oauth/google')
  @HttpCode(200)
  async oauthGoogle(@Body() body: { idToken: string }) {
    const result = await this.identity.oauthGoogle(body);
    return ok(result);
  }

  @Post('refresh')
  @HttpCode(200)
  async refresh(@Body() body: { refreshToken: string }) {
    const tokens = await this.identity.refresh(body.refreshToken);
    return ok({ tokens });
  }

  @Post('signout')
  @HttpCode(204)
  async signout(@Req() req: FastifyRequest) {
    const sessionId = readSessionId(req);
    await this.identity.signout(sessionId);
    return ok({});
  }

  // ─── email verification ────────────────────────────────────────
  @Post('email/verify-request')
  @HttpCode(202)
  async verifyRequest(@Req() req: FastifyRequest) {
    const userId = readUserId(req);
    await this.identity.requestEmailVerification(userId);
    return ok({});
  }

  @Post('email/verify')
  @HttpCode(200)
  async verifyEmail(@Body() body: { token: string }) {
    const result = await this.identity.verifyEmail(body.token);
    return ok(result);
  }

  // ─── password ──────────────────────────────────────────────────
  @Post('password/forgot')
  @HttpCode(202)
  async forgotPassword(@Body() body: { email: string }, @Req() req: FastifyRequest) {
    await this.identity.forgotPassword(body.email, req.ip ?? '');
    return ok({});
  }

  @Post('password/reset')
  @HttpCode(200)
  async resetPassword(@Body() body: { token: string; newPassword: string }) {
    await this.identity.resetPassword(body.token, body.newPassword);
    return ok({});
  }

  @Post('password/change')
  @HttpCode(200)
  async changePassword(
    @Body() body: { oldPassword: string; newPassword: string },
    @Req() req: FastifyRequest,
  ) {
    const userId = readUserId(req);
    await this.identity.changePassword(userId, body.oldPassword, body.newPassword);
    return ok({});
  }

  // ─── 2fa (TASK-012) — delegates to TotpService ─────────────────
  @Post('2fa/enroll')
  @HttpCode(200)
  async enrollTwoFactor(
    @Req() req: FastifyRequest,
    @Body() body: { accountLabel?: string },
  ) {
    const userId = readUserId(req);
    const result = await this.totp.enroll(userId, body.accountLabel ?? 'PromptLab');
    return ok(result);
  }

  @Post('2fa/verify')
  @HttpCode(200)
  async verifyTwoFactor(
    @Req() req: FastifyRequest,
    @Body() body: { code: string },
  ) {
    const userId = readUserId(req);
    const result = await this.totp.verify(userId, body.code);
    return ok(result);
  }

  @Post('2fa/disable')
  @HttpCode(200)
  async disableTwoFactor(
    @Req() req: FastifyRequest,
    @Body() body: { code: string },
  ) {
    const userId = readUserId(req);
    await this.totp.disable(userId, body.code);
    return ok({ disabled: true });
  }

  @Post('2fa/backup-codes/regenerate')
  @HttpCode(200)
  async regenerateBackupCodes(@Req() req: FastifyRequest) {
    const userId = readUserId(req);
    const result = await this.totp.regenerateBackupCodes(userId);
    return ok(result);
  }
}

@Controller('me')
export class MeController {
  constructor(private readonly identity: IdentityService) {}

  @Get()
  async me(@Req() req: FastifyRequest) {
    const userId = readUserId(req);
    const user = await this.identity.getUser(userId);
    if (!user) throw new UnauthorizedException({ code: 'SESSION_INVALID', message: 'Session invalid' });
    return ok(user);
  }

  @Patch()
  async updateMe(@Req() req: FastifyRequest, @Body() body: { language?: string }) {
    const userId = readUserId(req);
    const updated = await this.identity.updateProfile(userId, body);
    return ok(updated);
  }
}

// ─── helpers ─────────────────────────────────────────────────────
function ok<T>(data: T): ApiSuccess<T> {
  return { success: true, data };
}

/**
 * AuthGuard helper — extracts userId from `Authorization: Bearer <jwt>` header.
 * Falls back to `x-user-id` header for E2E test compatibility when
 * NODE_ENV !== 'production'.
 */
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
  // Dev/test fallback: header-based auth bypass.
  if (process.env['NODE_ENV'] !== 'production') {
    const value = (req.headers['x-user-id'] as string | undefined) ?? '';
    if (value) return value;
  }
  throw new UnauthorizedException({ code: 'UNAUTHENTICATED', message: 'Authentication required' });
}

function readSessionId(req: FastifyRequest): string {
  const authHeader = (req.headers['authorization'] as string | undefined) ?? '';
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    try {
      const claims = verifyAccessToken(token, jwtConfigFromEnv());
      return claims.jti;
    } catch {
      throw new UnauthorizedException({ code: 'UNAUTHENTICATED', message: 'Authentication required' });
    }
  }
  if (process.env['NODE_ENV'] !== 'production') {
    const value = (req.headers['x-session-id'] as string | undefined) ?? '';
    if (value) return value;
  }
  throw new UnauthorizedException({ code: 'UNAUTHENTICATED', message: 'Authentication required' });
}
