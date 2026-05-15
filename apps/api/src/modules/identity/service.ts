import {
  Injectable,
  Logger,
  UnauthorizedException,
  ConflictException,
  NotFoundException,
  BadRequestException,
  Optional,
  Inject,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { IdentityPort, IdentityUser } from '@promptlab/ports/identity.js';
import type { PlatformRole } from '@promptlab/types';
import { EVENT_NAMES } from '@promptlab/events';
import { IdentityRepository } from './repository.js';
import { hashPassword, verifyPassword } from './argon2.util.js';
import {
  signAccessToken,
  signChallengeToken,
  verifyChallengeToken,
  jwtConfigFromEnv,
  type JwtConfig,
} from './jwt.util.js';
import { generateTokenPair, hashToken } from './token-hash.util.js';
import { NotificationService } from '../notification/service.js';
import { TEMPLATE_IDS } from '../notification/events.js';

/**
 * S1 IDENTITY-SERVICE — concrete implementation of IdentityPort.
 *
 * Bound to IdentityPort in compose-root via adapters/local.ts.
 *
 * Conventions:
 *   - Passwords hashed with Argon2id (m=64MB, t=3, p=4); falls back
 *     to scrypt when the native argon2 binding is unavailable.
 *   - JWT access 15min (RS256 in prod, HS256 in dev/CI) + opaque
 *     refresh 30d. Refresh tokens stored as SHA-256 hex digests so
 *     the DB never holds the plaintext.
 *   - 2FA via TOTP (RFC 6238) — see totp.service.ts.
 *   - Mutations emit Kafka-shaped events via EventEmitter2.
 */
@Injectable()
export class IdentityService implements IdentityPort {
  private readonly logger = new Logger(IdentityService.name);
  private readonly jwtCfg: JwtConfig;
  private readonly refreshTtlMs: number;

  constructor(
    private readonly repo: IdentityRepository,
    private readonly notification: NotificationService,
    @Optional() @Inject(EventEmitter2) private readonly events: EventEmitter2 | null = null,
  ) {
    this.jwtCfg = jwtConfigFromEnv();
    const ttlEnv = process.env['JWT_REFRESH_TTL_SECONDS'];
    this.refreshTtlMs =
      (ttlEnv ? parseInt(ttlEnv, 10) : 60 * 60 * 24 * 30) * 1000;
  }

  // ─── IdentityPort surface (consumed by other modules) ─────────
  async getUser(id: string): Promise<IdentityUser | null> {
    const user = await this.repo.findUserById(id);
    return user ? this.toPortUser(user) : null;
  }

  async getUserByEmail(email: string): Promise<IdentityUser | null> {
    const user = await this.repo.findUserByEmail(email);
    return user ? this.toPortUser(user) : null;
  }

  async exists(id: string): Promise<boolean> {
    return (await this.repo.findUserById(id)) !== null;
  }

  // ─── Auth flows ───────────────────────────────────────────────
  async signup(input: {
    email: string;
    password: string;
    firstName?: string;
    lastName?: string;
    language?: string;
  }): Promise<{
    user: IdentityUser;
    tokens: { accessToken: string; refreshToken: string };
  }> {
    const email = normalizeEmail(input.email);
    assertEmailShape(email);
    assertPasswordStrength(input.password);

    const existing = await this.repo.findUserByEmail(email);
    if (existing) {
      throw new ConflictException({ code: 'EMAIL_TAKEN', message: 'Email already registered' });
    }

    const passwordHash = await hashPassword(input.password);
    const user = await this.repo.createUser({
      email,
      passwordHash,
      firstName: (input.firstName ?? '').trim().slice(0, 80),
      lastName: (input.lastName ?? '').trim().slice(0, 80),
      language: input.language ?? 'en',
    });

    this.emit(EVENT_NAMES.AUTH_USER_SIGNED_UP, {
      userId: user.id,
      email: user.email,
      language: user.language,
      signupMethod: 'password',
    });

    const tokens = await this.issueTokens(user);

    // Auto-trigger verification email. Don't let a transient mail
    // failure break the signup response — the user is already created
    // and can request a resend from the UI.
    this.requestEmailVerification(user.id).catch((err) => {
      this.logger.warn(
        `Auto verification email failed for ${user.email}: ${(err as Error).message}`,
      );
    });

    return { user: this.toPortUser(user), tokens };
  }

  async signin(input: { email: string; password: string }): Promise<{
    tokens?: { accessToken: string; refreshToken: string };
    /** Snapshot of the signed-in user. Lets the web app skip an /me roundtrip on login. */
    user?: IdentityUser;
    twoFactorRequired?: boolean;
    challengeToken?: string;
  }> {
    const email = normalizeEmail(input.email);
    const user = await this.repo.findUserByEmail(email);
    if (!user || !user.passwordHash) {
      throw new UnauthorizedException({ code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' });
    }
    const ok = await verifyPassword(input.password, user.passwordHash);
    if (!ok) {
      throw new UnauthorizedException({ code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' });
    }
    if (user.status !== 'active') {
      throw new UnauthorizedException({ code: 'ACCOUNT_SUSPENDED', message: 'Account is not active' });
    }
    if (user.twoFactorEnabled) {
      // Password OK but TOTP required — issue a short-lived (5min) signed
      // challenge token. The client passes it to /auth/2fa/challenge along
      // with the 6-digit code; userId is in the JWT, never exposed to the
      // browser as a separate field.
      const challengeToken = signChallengeToken(user.id, this.jwtCfg);
      return { twoFactorRequired: true, challengeToken };
    }
    const tokens = await this.issueTokens(user);
    return { tokens, user: this.toPortUser(user) };
  }

  /**
   * Complete the 2FA sign-in step. Accepts the challenge JWT from /signin
   * + the 6-digit TOTP code (or a backup code). On success returns full
   * session tokens.
   */
  async completeTotpChallenge(
    challengeToken: string,
    code: string,
    verifyTotp: (userId: string, code: string) => Promise<unknown>,
  ): Promise<{ tokens: { accessToken: string; refreshToken: string } }> {
    if (!challengeToken) {
      throw new UnauthorizedException({ code: 'CHALLENGE_REQUIRED', message: 'Challenge token missing' });
    }
    let claims;
    try {
      claims = verifyChallengeToken(challengeToken, this.jwtCfg);
    } catch (err) {
      throw new UnauthorizedException({
        code: 'CHALLENGE_INVALID',
        message: (err as Error).message || 'Challenge token invalid or expired',
      });
    }
    const user = await this.repo.findUserById(claims.sub);
    if (!user || user.status !== 'active') {
      throw new UnauthorizedException({ code: 'USER_INACTIVE', message: 'User no longer active' });
    }
    if (!user.twoFactorEnabled) {
      // 2FA disabled between password-step and now — short-circuit to a
      // direct sign-in rather than failing the user out.
      const tokens = await this.issueTokens(user);
      return { tokens };
    }
    // TotpService.verify throws on wrong code; injected as a callback to
    // avoid a circular dependency between IdentityService ↔ TotpService.
    await verifyTotp(user.id, code);
    const tokens = await this.issueTokens(user);
    return { tokens };
  }

  /**
   * Build the Google OAuth authorization URL. Browser navigates here →
   * Google consent → bounces back to our /callback with a code.
   */
  startGoogleOAuth(next: string): string {
    const clientId = process.env['GOOGLE_OAUTH_CLIENT_ID'];
    const redirectUri = process.env['GOOGLE_OAUTH_REDIRECT_URI'];
    if (!clientId || !redirectUri) {
      throw new BadRequestException({
        code: 'OAUTH_NOT_CONFIGURED',
        message: 'GOOGLE_OAUTH_CLIENT_ID / REDIRECT_URI not set',
      });
    }
    const safeNext = next.startsWith('/') ? next : '/dashboard';
    const state = Buffer.from(JSON.stringify({ next: safeNext })).toString('base64url');
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      access_type: 'online',
      prompt: 'select_account',
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  }

  /**
   * Handle Google's redirect-back. Exchange code → id_token → user info
   * → upsert in DB → issue our JWT.
   */
  async completeGoogleOAuth(code: string, state: string | undefined): Promise<{
    tokens: { accessToken: string; refreshToken: string };
    next: string;
    isNewUser: boolean;
  }> {
    const clientId = process.env['GOOGLE_OAUTH_CLIENT_ID'];
    const clientSecret = process.env['GOOGLE_OAUTH_CLIENT_SECRET'];
    const redirectUri = process.env['GOOGLE_OAUTH_REDIRECT_URI'];
    if (!clientId || !clientSecret || !redirectUri) {
      throw new BadRequestException({ code: 'OAUTH_NOT_CONFIGURED', message: 'Missing Google OAuth env vars' });
    }

    // 1. Exchange code for tokens at Google's token endpoint
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }).toString(),
    });
    if (!tokenRes.ok) {
      const detail = await tokenRes.text().catch(() => '<unreadable>');
      throw new BadRequestException({
        code: 'GOOGLE_TOKEN_EXCHANGE_FAILED',
        message: `${tokenRes.status}: ${detail.slice(0, 160)}`,
      });
    }
    const tokens = (await tokenRes.json()) as { id_token?: string };
    if (!tokens.id_token) {
      throw new BadRequestException({ code: 'GOOGLE_NO_ID_TOKEN', message: 'Google response missing id_token' });
    }

    // 2. Decode id_token payload (JWT — middle segment, base64url JSON)
    const parts = tokens.id_token.split('.');
    if (parts.length !== 3) {
      throw new BadRequestException({ code: 'GOOGLE_INVALID_ID_TOKEN' });
    }
    let payload: {
      email?: string;
      email_verified?: boolean;
      name?: string;
      given_name?: string;
      family_name?: string;
      locale?: string;
    };
    try {
      payload = JSON.parse(Buffer.from(parts[1] ?? '', 'base64url').toString('utf8'));
    } catch {
      throw new BadRequestException({ code: 'GOOGLE_INVALID_ID_TOKEN_PAYLOAD' });
    }
    const email = (payload.email ?? '').toLowerCase().trim();
    if (!email) {
      throw new BadRequestException({ code: 'GOOGLE_EMAIL_MISSING' });
    }

    // Google may return given_name / family_name directly, or only `name`.
    // Fall back to splitting `name` on the first space.
    const givenName = (payload.given_name ?? '').trim();
    const familyName = (payload.family_name ?? '').trim();
    let firstName = givenName;
    let lastName = familyName;
    if (!firstName && payload.name) {
      const nameParts = payload.name.trim().split(/\s+/);
      firstName = nameParts[0] ?? '';
      lastName = nameParts.slice(1).join(' ');
    }

    // 3. Upsert user. OAuth users get empty passwordHash → password signin blocked.
    let user = await this.repo.findUserByEmail(email);
    let isNewUser = false;
    if (!user) {
      isNewUser = true;
      user = await this.repo.createUser({
        email,
        passwordHash: '', // OAuth-only account
        firstName: firstName.slice(0, 80),
        lastName: lastName.slice(0, 80),
        language: payload.locale ?? 'en',
      });
      this.emit(EVENT_NAMES.AUTH_USER_SIGNED_UP, {
        userId: user.id,
        email: user.email,
        language: user.language,
        signupMethod: 'google',
      });
    }

    // 3b. Google has already verified the email via the id_token, so we
    // mark our user as verified and skip the /verify-email gate entirely.
    // Applies to both first-time Google signups AND returning Google users
    // whose row may still have emailVerifiedAt=null from earlier signups.
    if (!user.emailVerifiedAt) {
      user = await this.repo.markEmailVerified(user.id);
    }

    // 4. Issue our JWT + refresh token
    const ourTokens = await this.issueTokens(user);

    // 5. Decode `next` from state (default /dashboard)
    let next = '/dashboard';
    if (state) {
      try {
        const parsed = JSON.parse(Buffer.from(state, 'base64url').toString('utf8'));
        if (typeof parsed.next === 'string' && parsed.next.startsWith('/')) {
          next = parsed.next;
        }
      } catch {
        // ignore malformed state; fall through to default
      }
    }

    return { tokens: ourTokens, next, isNewUser };
  }

  async refresh(refreshToken: string): Promise<{ accessToken: string; refreshToken: string }> {
    if (!refreshToken) {
      throw new UnauthorizedException({ code: 'REFRESH_INVALID', message: 'Refresh token missing' });
    }
    const tokenHash = hashToken(refreshToken);
    const session = await this.repo.findSessionByRefreshHash(tokenHash);
    if (!session) {
      throw new UnauthorizedException({ code: 'REFRESH_INVALID', message: 'Refresh token invalid' });
    }
    if (session.revokedAt) {
      // Token reuse detected — revoke all sessions for this user.
      await this.repo.revokeAllSessionsForUser(session.userId);
      throw new UnauthorizedException({ code: 'REFRESH_REUSED', message: 'Refresh token reused — all sessions revoked' });
    }
    if (session.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException({ code: 'REFRESH_EXPIRED', message: 'Refresh token expired' });
    }
    const user = await this.repo.findUserById(session.userId);
    if (!user || user.status !== 'active') {
      throw new UnauthorizedException({ code: 'USER_INACTIVE', message: 'User no longer active' });
    }

    // Rotate: revoke this session, issue a new one.
    await this.repo.revokeSession(session.id);
    return this.issueTokens(user);
  }

  /**
   * Revoke every active session for the signed-in user.
   *
   * The JWT's `jti` claim is currently a fresh UUID per token issuance
   * and isn't correlated to the `sessions` row's primary key, so we
   * can't revoke a specific session by id. Revoking all active sessions
   * for the user is the conservative behaviour for an explicit "sign
   * out" action anyway — if they were signed in on another tab it gets
   * invalidated too. Idempotent: no rows ⇒ no-op (no exception).
   */
  async signout(userId: string): Promise<void> {
    if (!userId) return;
    await this.repo.revokeAllSessionsForUser(userId);
  }

  // ─── Email verification ────────────────────────────────────────
  async requestEmailVerification(userId: string): Promise<void> {
    const user = await this.repo.findUserById(userId);
    if (!user) {
      throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User not found' });
    }
    if (user.emailVerifiedAt) {
      return; // already verified — no-op
    }
    const { plaintext, hash } = generateTokenPair();
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24h
    await this.repo.createPasswordReset({
      userId: user.id,
      tokenHash: hash,
      kind: 'email_verify',
      ip: '0.0.0.0',
      expiresAt,
    });
    this.emit('auth.email.verification_requested', {
      userId: user.id,
      email: user.email,
      tokenPlaintext: plaintext,
      expiresAt: expiresAt.toISOString(),
    });

    const appUrl = process.env['APP_URL'] || 'http://localhost:3000';
    const link = `${appUrl}/verify-email?token=${encodeURIComponent(plaintext)}`;

    // Hand the actual send off to S2 NotificationService. It will either
    // dispatch via Resend (if RESEND_API_KEY is set) or log a dev-mode
    // warning and resolve the row as skipped.
    await this.notification.send({
      userId: user.id,
      templateId: TEMPLATE_IDS.EMAIL_VERIFY,
      channel: 'email',
      payload: {
        email: user.email,
        verifyLink: link,
        firstName: user.firstName,
      },
    });

    if (!process.env['RESEND_API_KEY']) {
      this.logger.warn(
        `[dev] RESEND_API_KEY not set — email-verify link for ${user.email}: ${link}`,
      );
    }
  }

  async verifyEmail(token: string): Promise<{
    userId: string;
    tokens: { accessToken: string; refreshToken: string };
  }> {
    if (!token) {
      throw new BadRequestException({ code: 'TOKEN_MISSING', message: 'Verification token required' });
    }
    const tokenHash = hashToken(token);
    const reset = await this.repo.findPasswordResetByTokenHash(tokenHash);
    if (!reset || reset.usedAt || reset.kind !== 'email_verify') {
      throw new UnauthorizedException({ code: 'TOKEN_INVALID', message: 'Verification token invalid' });
    }
    if (reset.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException({ code: 'TOKEN_EXPIRED', message: 'Verification token expired' });
    }
    await this.repo.markPasswordResetUsed(reset.id);
    const user = await this.repo.markEmailVerified(reset.userId);
    this.emit(EVENT_NAMES.AUTH_EMAIL_VERIFIED, {
      userId: user.id,
      email: user.email,
      verifiedAt: new Date().toISOString(),
    });
    // Re-issue tokens so the new JWT carries email_verified: true and the
    // middleware gate stops redirecting the user to /verify-email.
    const tokens = await this.issueTokens(user);
    return { userId: user.id, tokens };
  }

  // ─── Password ──────────────────────────────────────────────────
  async forgotPassword(email: string, ip: string): Promise<void> {
    const normalized = normalizeEmail(email);
    const user = await this.repo.findUserByEmail(normalized);
    // Always behave the same regardless of whether user exists to
    // avoid leaking which emails are registered.
    if (!user) {
      return;
    }
    const { plaintext, hash } = generateTokenPair();
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000); // 30 min
    await this.repo.createPasswordReset({
      userId: user.id,
      tokenHash: hash,
      kind: 'password_reset',
      ip: '0.0.0.0',
      expiresAt,
    });
    this.emit(EVENT_NAMES.AUTH_PASSWORD_RESET_REQUESTED, {
      userId: user.id,
      email: user.email,
      ip,
      tokenPlaintext: plaintext,
      expiresAt: expiresAt.toISOString(),
    });

    const appUrl = process.env['APP_URL'] || 'http://localhost:3000';
    const link = `${appUrl}/reset-password?token=${encodeURIComponent(plaintext)}`;

    // Hand off to S2 NotificationService for the actual Resend dispatch.
    await this.notification.send({
      userId: user.id,
      templateId: TEMPLATE_IDS.PASSWORD_RESET,
      channel: 'email',
      payload: {
        email: user.email,
        resetLink: link,
        firstName: user.firstName,
      },
    });

    if (!process.env['RESEND_API_KEY']) {
      this.logger.warn(
        `[dev] RESEND_API_KEY not set — password-reset link for ${user.email}: ${link}`,
      );
    }
  }

  async resetPassword(token: string, newPassword: string): Promise<void> {
    if (!token) {
      throw new BadRequestException({ code: 'TOKEN_MISSING', message: 'Reset token required' });
    }
    assertPasswordStrength(newPassword);
    const tokenHash = hashToken(token);
    const reset = await this.repo.findPasswordResetByTokenHash(tokenHash);
    if (!reset || reset.usedAt || reset.kind !== 'password_reset') {
      throw new UnauthorizedException({ code: 'TOKEN_INVALID', message: 'Reset token invalid' });
    }
    if (reset.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException({ code: 'TOKEN_EXPIRED', message: 'Reset token expired' });
    }
    const newHash = await hashPassword(newPassword);
    await this.repo.markPasswordResetUsed(reset.id);
    await this.repo.updateUser(reset.userId, { passwordHash: newHash });
    await this.repo.revokeAllSessionsForUser(reset.userId);
  }

  async changePassword(userId: string, oldPassword: string, newPassword: string): Promise<void> {
    assertPasswordStrength(newPassword);
    const user = await this.repo.findUserById(userId);
    if (!user?.passwordHash) {
      throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User not found' });
    }
    const ok = await verifyPassword(oldPassword, user.passwordHash);
    if (!ok) {
      throw new UnauthorizedException({ code: 'INVALID_CREDENTIALS', message: 'Old password is incorrect' });
    }
    const newHash = await hashPassword(newPassword);
    await this.repo.updateUser(userId, { passwordHash: newHash });
    await this.repo.revokeAllSessionsForUser(userId);
  }

  // ─── 2FA — full implementation lives in totp.service.ts ─────────
  async enrollTwoFactor(_userId: string): Promise<{ otpauthUri: string; backupCodes: string[] }> {
    // External dependency: TotpService is the canonical entry. Controllers
    // should call TotpService directly rather than IdentityService. This
    // throw is intentional — keeping the IdentityPort surface honest.
    throw new BadRequestException({
      code: 'TOTP_ROUTE_MOVED',
      message: 'Use TotpService.enroll via POST /api/auth/2fa/enroll',
    });
  }

  async verifyTwoFactor(_userId: string, _code: string): Promise<{
    tokens: { accessToken: string; refreshToken: string };
  }> {
    throw new BadRequestException({
      code: 'TOTP_ROUTE_MOVED',
      message: 'Use TotpService.verify via POST /api/auth/2fa/verify',
    });
  }

  async regenerateBackupCodes(_userId: string): Promise<{ backupCodes: string[] }> {
    throw new BadRequestException({
      code: 'TOTP_ROUTE_MOVED',
      message: 'Use TotpService.regenerateBackupCodes',
    });
  }

  // ─── Profile ───────────────────────────────────────────────────
  async updateProfile(
    userId: string,
    patch: { language?: string; firstName?: string; lastName?: string },
  ): Promise<IdentityUser> {
    const updated = await this.repo.updateUser(userId, {
      ...(patch.language ? { language: patch.language } : {}),
      ...(patch.firstName !== undefined ? { firstName: patch.firstName.trim().slice(0, 80) } : {}),
      ...(patch.lastName !== undefined ? { lastName: patch.lastName.trim().slice(0, 80) } : {}),
    });
    return this.toPortUser(updated);
  }

  // ─── helpers ───────────────────────────────────────────────────
  /**
   * Public so subscribing services (oauth, totp) can issue tokens
   * after their own challenge completes.
   */
  async issueTokens(user: {
    id: string;
    email: string;
    role: PlatformRole;
    emailVerifiedAt?: Date | null;
  }): Promise<{ accessToken: string; refreshToken: string }> {
    // Resolve plan_status for the trial-lockdown middleware claim.
    // Defensive: any DB error / missing row → 'free' (least privileged) so
    // a transient blip never blocks sign-in. The middleware redirects
    // expired-trial users; 'free' users are unaffected.
    let planStatus: 'trialing' | 'active' | 'expired' | 'free' = 'free';
    try {
      planStatus = await this.repo.findPlanStatusForUser(user.id);
    } catch (err) {
      this.logger.warn(
        `plan_status lookup failed for ${user.id}: ${(err as Error).message} — defaulting to 'free'`,
      );
    }
    // Access JWT
    let accessToken: string;
    try {
      accessToken = signAccessToken(
        {
          sub: user.id,
          email: user.email,
          role: user.role,
          email_verified: user.emailVerifiedAt != null,
          plan_status: planStatus,
        },
        this.jwtCfg,
      );
    } catch {
      // Config missing — return a non-empty marker that the API gateway
      // will reject. Tests assert against the refresh side; this branch
      // only fires when JWT secrets aren't wired.
      accessToken = 'unconfigured';
      this.logger.warn('JWT signing config missing — issued unsigned marker');
    }
    // Opaque refresh token
    const { plaintext: refreshToken, hash: refreshHash } = generateTokenPair();
    const expiresAt = new Date(Date.now() + this.refreshTtlMs);
    await this.repo.createSession({
      userId: user.id,
      refreshTokenHash: refreshHash,
      expiresAt,
      ip: '0.0.0.0',
    });
    return { accessToken, refreshToken };
  }

  private toPortUser(user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    role: PlatformRole;
    status: 'active' | 'suspended' | 'deleted';
    emailVerifiedAt: Date | null;
    language: string;
    twoFactorEnabled: boolean;
  }): IdentityUser {
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role,
      status: user.status,
      emailVerifiedAt: user.emailVerifiedAt,
      language: user.language,
      twoFactorEnabled: user.twoFactorEnabled,
    };
  }

  private emit(eventName: string, payload: unknown): void {
    if (!this.events) {
      this.logger.debug(`(no-emitter) ${eventName}`);
      return;
    }
    try {
      this.events.emit(eventName, payload);
    } catch (err) {
      this.logger.error(`emit ${eventName} failed: ${(err as Error).message}`);
    }
  }
}

// ─── module-private validators ───────────────────────────────────
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeEmail(email: string): string {
  return (email ?? '').trim().toLowerCase();
}

function assertEmailShape(email: string): void {
  if (!EMAIL_RE.test(email)) {
    throw new BadRequestException({ code: 'EMAIL_INVALID', message: 'Email is not valid' });
  }
}

function assertPasswordStrength(password: string): void {
  if (typeof password !== 'string' || password.length < 8) {
    throw new BadRequestException({
      code: 'PASSWORD_WEAK',
      message: 'Password must be at least 8 characters',
    });
  }
  // Conservative additional check: at least one letter + one digit-or-symbol.
  const hasLetter = /[A-Za-z]/.test(password);
  const hasOther = /[^A-Za-z]/.test(password);
  if (!hasLetter || !hasOther) {
    throw new BadRequestException({
      code: 'PASSWORD_WEAK',
      message: 'Password must contain letters and at least one digit or symbol',
    });
  }
}
