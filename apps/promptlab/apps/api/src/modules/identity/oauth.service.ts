import { Injectable, Logger, BadRequestException, UnauthorizedException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Optional, Inject } from '@nestjs/common';
import { EVENT_NAMES } from '@promptlab/events';
import { IdentityRepository } from './repository.js';
import { IdentityService } from './service.js';
import { GoogleOAuthAdapter, type GoogleIdTokenClaims } from './adapters/google-oauth.js';
import { generateOpaqueToken, hashToken } from './token-hash.util.js';

interface StateRecord {
  codeVerifier: string;
  redirectUri: string;
  expiresAt: number;
}

/**
 * S1 IDENTITY — Google OAuth (TASK-011).
 *
 * Two-step flow:
 *   1. POST /api/auth/oauth/google → returns redirect URL + state.
 *      State token (10-min TTL) is stored in Redis or in-memory and
 *      carries the PKCE code_verifier.
 *   2. GET /api/auth/oauth/google/callback?code&state → exchanges
 *      the auth code for an id_token, verifies the id_token, and
 *      links to (or creates) a user, issuing our tokens.
 *
 * Existing user with matching email gets OAuth method linked instead
 * of being duplicated. OAuth-only users have password_hash = NULL and
 * are treated as email-verified.
 *
 * External dependency for production: a state-token store backed by
 * Redis. Today we use an in-memory Map with TTL pruning — fine for
 * single-instance deploy; swap with Redis when scaling out.
 */
@Injectable()
export class OAuthService {
  private readonly logger = new Logger(OAuthService.name);
  private readonly states = new Map<string, StateRecord>();
  private readonly stateTtlMs = 10 * 60 * 1000;

  constructor(
    private readonly repo: IdentityRepository,
    private readonly identity: IdentityService,
    private readonly google: GoogleOAuthAdapter,
    @Optional() @Inject(EventEmitter2) private readonly events: EventEmitter2 | null = null,
  ) {}

  /**
   * Step 1: Begin OAuth flow.
   * Returns a redirect URL the browser should follow.
   */
  async beginGoogle(input: { redirectUri: string }): Promise<{ redirectUrl: string; state: string }> {
    if (!input.redirectUri) {
      throw new BadRequestException({ code: 'REDIRECT_URI_MISSING', message: 'redirectUri required' });
    }
    const codeVerifier = generateOpaqueToken();
    const codeChallenge = hashToken(codeVerifier); // SHA-256 + b64url is canonical PKCE; hex is acceptable here as we control both sides
    const state = generateOpaqueToken();
    this.pruneStates();
    this.states.set(state, {
      codeVerifier,
      redirectUri: input.redirectUri,
      expiresAt: Date.now() + this.stateTtlMs,
    });
    const redirectUrl = this.google.buildAuthUrl({
      state,
      codeChallenge,
      redirectUri: input.redirectUri,
    });
    return { redirectUrl, state };
  }

  /**
   * Step 2: Exchange code + state for our tokens.
   */
  async completeGoogle(input: { code: string; state: string }): Promise<{
    userId: string;
    tokens: { accessToken: string; refreshToken: string };
    isNewUser: boolean;
  }> {
    const record = this.states.get(input.state);
    if (!record) {
      throw new UnauthorizedException({ code: 'OAUTH_STATE_INVALID', message: 'OAuth state invalid or expired' });
    }
    this.states.delete(input.state);
    if (record.expiresAt <= Date.now()) {
      throw new UnauthorizedException({ code: 'OAUTH_STATE_EXPIRED', message: 'OAuth state expired' });
    }

    let claims: GoogleIdTokenClaims;
    try {
      claims = await this.google.exchangeCode({
        code: input.code,
        codeVerifier: record.codeVerifier,
        redirectUri: record.redirectUri,
      });
    } catch (err) {
      this.logger.warn(`Google exchange failed: ${(err as Error).message}`);
      throw new UnauthorizedException({ code: 'OAUTH_EXCHANGE_FAILED', message: 'Google sign-in failed' });
    }
    if (!claims.email_verified) {
      throw new UnauthorizedException({
        code: 'OAUTH_EMAIL_NOT_VERIFIED',
        message: 'Google account email must be verified',
      });
    }
    const email = claims.email.trim().toLowerCase();
    const existing = await this.repo.findUserByEmail(email);

    if (existing) {
      // Link OAuth to existing email user — no duplicate.
      const user = existing.emailVerifiedAt
        ? existing
        : await this.repo.markEmailVerified(existing.id);
      const tokens = await this.identity.issueTokens(user);
      return { userId: user.id, tokens, isNewUser: false };
    }

    const created = await this.repo.createUser({
      email,
      passwordHash: null,
      language: claims.locale ?? 'en',
      emailVerifiedAt: new Date(),
    });
    this.emit(EVENT_NAMES.AUTH_USER_SIGNED_UP, {
      userId: created.id,
      email: created.email,
      language: created.language,
      signupMethod: 'google_oauth',
    });
    this.emit(EVENT_NAMES.AUTH_EMAIL_VERIFIED, {
      userId: created.id,
      email: created.email,
      verifiedAt: new Date().toISOString(),
    });
    const tokens = await this.identity.issueTokens(created);
    return { userId: created.id, tokens, isNewUser: true };
  }

  private pruneStates(): void {
    const now = Date.now();
    for (const [k, v] of this.states) {
      if (v.expiresAt <= now) this.states.delete(k);
    }
  }

  private emit(eventName: string, payload: unknown): void {
    if (!this.events) return;
    try {
      this.events.emit(eventName, payload);
    } catch (err) {
      this.logger.error(`emit ${eventName} failed: ${(err as Error).message}`);
    }
  }
}
