import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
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
  async signup(
    @Body()
    body: {
      email: string;
      password: string;
      firstName?: string;
      lastName?: string;
      language?: string;
    },
  ) {
    const result = await this.identity.signup(body);
    return ok(result);
  }

  @Post('signin')
  @HttpCode(200)
  async signin(@Body() body: { email: string; password: string }) {
    const result = await this.identity.signin(body);
    return ok(result);
  }

  // Two-factor challenge completion. The signin response returns a
  // 5-minute signed challenge token when 2FA is enabled; the client
  // posts it back here with the 6-digit code (or backup code) and
  // receives the real session tokens.
  @Post('2fa/challenge')
  @HttpCode(200)
  async twoFactorChallenge(
    @Body() body: { challengeToken: string; code: string },
  ) {
    const result = await this.identity.completeTotpChallenge(
      body.challengeToken,
      body.code,
      (userId, code) => this.totp.verify(userId, code),
    );
    return ok(result);
  }

  // ─── Google OAuth — redirect flow ───────────────────────────────
  // GET /api/auth/oauth/google?next=/app
  //   Browser navigation → 302 to Google consent page.
  @Get('oauth/google')
  async oauthGoogleStart(
    @Query('next') next: string | undefined,
    @Res({ passthrough: false }) reply: FastifyReply,
  ) {
    try {
      const url = this.identity.startGoogleOAuth(next ?? '/dashboard');
      return reply.redirect(url, 302);
    } catch (err) {
      const code = (err as { code?: string }).code ?? 'OAUTH_NOT_CONFIGURED';
      const appUrl = (process.env['APP_URL'] || 'http://localhost:3000');
      return reply.redirect(`${appUrl}/sign-in?error=${encodeURIComponent(code)}`, 302);
    }
  }

  // GET /api/auth/oauth/google/callback?code=...&state=...
  //   Google sends user back here after consent. We exchange the code
  //   for an id_token, upsert the user, issue our JWT, then redirect to
  //   the web app's /oauth-success page with the tokens in URL hash
  //   (hash is not sent to server → tokens stay client-side).
  @Get('oauth/google/callback')
  async oauthGoogleCallback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') googleError: string | undefined,
    @Res({ passthrough: false }) reply: FastifyReply,
  ) {
    const appUrl = (process.env['APP_URL'] || 'http://localhost:3000');
    if (googleError) {
      return reply.redirect(`${appUrl}/sign-in?error=${encodeURIComponent(googleError)}`, 302);
    }
    if (!code) {
      return reply.redirect(`${appUrl}/sign-in?error=missing_code`, 302);
    }
    try {
      const { tokens, next } = await this.identity.completeGoogleOAuth(code, state);
      // Tokens go in the URL fragment — browsers don't send `#` to servers,
      // so they only reach the client-side oauth-success page.
      const target = `${appUrl}/oauth-success#access_token=${encodeURIComponent(tokens.accessToken)}&refresh_token=${encodeURIComponent(tokens.refreshToken)}&next=${encodeURIComponent(next)}`;
      return reply.redirect(target, 302);
    } catch (err) {
      const c = (err as { code?: string; response?: { code?: string } }).code
        ?? (err as { response?: { code?: string } }).response?.code
        ?? 'OAUTH_CALLBACK_FAILED';
      return reply.redirect(`${appUrl}/sign-in?error=${encodeURIComponent(c)}`, 302);
    }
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
    // Revoke by userId — see IdentityService.signout for rationale.
    // Idempotent: a missing/expired token returns 204 instead of 401 so
    // the client doesn't surface a confusing error on the way out.
    const userId = readUserIdSafe(req);
    if (userId) await this.identity.signout(userId);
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
    // Returns { userId, tokens } — tokens carry email_verified: true so the
    // web /verify-email page can call setTokens() and unblock the dashboard gate.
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

  // ─── 2fa ── delegates to TotpService ──────────────────────────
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
  async updateMe(
    @Req() req: FastifyRequest,
    @Body() body: { language?: string; firstName?: string; lastName?: string },
  ) {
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
 * Best-effort userId extraction — returns null instead of throwing when the
 * token is missing/invalid. Used by routes like /signout where a 401 on the
 * way out (already-expired session) is worse UX than a silent success.
 */
function readUserIdSafe(req: FastifyRequest): string | null {
  const authHeader = (req.headers['authorization'] as string | undefined) ?? '';
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    try {
      const claims = verifyAccessToken(token, jwtConfigFromEnv());
      return claims.sub;
    } catch {
      return null;
    }
  }
  if (process.env['NODE_ENV'] !== 'production') {
    const value = (req.headers['x-user-id'] as string | undefined) ?? '';
    if (value) return value;
  }
  return null;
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
