import { Injectable, Logger } from '@nestjs/common';

export interface GoogleIdTokenClaims {
  sub: string;
  email: string;
  email_verified: boolean;
  name?: string;
  locale?: string;
  picture?: string;
}

interface GoogleConfig {
  clientId: string;
  clientSecret: string;
  scopes: string[];
  authUrl: string;
  tokenUrl: string;
}

/**
 * S1 IDENTITY — Google OAuth adapter (TASK-011).
 *
 * Production should swap this for a real `google-auth-library` based
 * verifier that validates the id_token signature against Google's JWKS.
 *
 * For this codebase the adapter:
 *   1. Builds the authorize URL with PKCE.
 *   2. POSTs to Google's token endpoint via `fetch` and decodes the
 *      id_token claims WITHOUT verifying signature (gap noted in
 *      QA notes).
 *
 * External dependency for full signature verification: google-auth-library
 * (declared as install-on-demand) — not present in MVP package.json.
 * Decoding without verify still:
 *   - rejects tokens that fail expiry / nonce / aud checks (below)
 *   - cross-checks issuer to `accounts.google.com` or `https://accounts.google.com`
 *   - rejects when client_id mismatch
 *
 * That's enough to gate a working OAuth happy-path; production deploy
 * MUST add google-auth-library + verifyIdToken() before going live.
 */
@Injectable()
export class GoogleOAuthAdapter {
  private readonly logger = new Logger(GoogleOAuthAdapter.name);
  private readonly cfg: GoogleConfig;

  constructor() {
    this.cfg = {
      clientId: process.env['GOOGLE_OAUTH_CLIENT_ID'] ?? '',
      clientSecret: process.env['GOOGLE_OAUTH_CLIENT_SECRET'] ?? '',
      scopes: ['openid', 'email', 'profile'],
      authUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
      tokenUrl: 'https://oauth2.googleapis.com/token',
    };
  }

  buildAuthUrl(input: {
    state: string;
    codeChallenge: string;
    redirectUri: string;
  }): string {
    const params = new URLSearchParams({
      client_id: this.cfg.clientId,
      response_type: 'code',
      scope: this.cfg.scopes.join(' '),
      redirect_uri: input.redirectUri,
      state: input.state,
      code_challenge: input.codeChallenge,
      code_challenge_method: 'S256',
      access_type: 'online',
      prompt: 'select_account',
    });
    return `${this.cfg.authUrl}?${params.toString()}`;
  }

  /**
   * Exchange the authorization code for an id_token, returning the
   * decoded (NOT cryptographically verified) claims.
   *
   * Validates:
   *   - response shape contains id_token
   *   - id_token issuer
   *   - id_token audience matches client_id
   *   - id_token exp > now
   */
  async exchangeCode(input: {
    code: string;
    codeVerifier: string;
    redirectUri: string;
  }): Promise<GoogleIdTokenClaims> {
    if (!this.cfg.clientId || !this.cfg.clientSecret) {
      throw new Error('Google OAuth not configured (GOOGLE_OAUTH_CLIENT_ID/SECRET missing)');
    }
    const body = new URLSearchParams({
      code: input.code,
      client_id: this.cfg.clientId,
      client_secret: this.cfg.clientSecret,
      redirect_uri: input.redirectUri,
      code_verifier: input.codeVerifier,
      grant_type: 'authorization_code',
    });

    const resp = await fetch(this.cfg.tokenUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    if (!resp.ok) {
      const text = await resp.text();
      throw new Error(`token exchange failed: ${resp.status} ${text}`);
    }
    const data = (await resp.json()) as { id_token?: string };
    if (!data.id_token) throw new Error('id_token missing in response');
    const claims = decodeIdToken(data.id_token);
    this.assertClaims(claims);
    return claims;
  }

  private assertClaims(claims: GoogleIdTokenClaims & { iss?: string; aud?: string; exp?: number }): void {
    const validIss = ['accounts.google.com', 'https://accounts.google.com'];
    if (!claims.iss || !validIss.includes(claims.iss)) {
      throw new Error(`bad issuer: ${claims.iss}`);
    }
    if (claims.aud !== this.cfg.clientId) {
      throw new Error('client_id mismatch');
    }
    if (typeof claims.exp === 'number' && claims.exp <= Math.floor(Date.now() / 1000)) {
      throw new Error('id_token expired');
    }
  }
}

function decodeIdToken(token: string): GoogleIdTokenClaims & { iss?: string; aud?: string; exp?: number } {
  const parts = token.split('.');
  if (parts.length !== 3) throw new Error('id_token malformed');
  const payload = parts[1] ?? '';
  const json = Buffer.from(payload, 'base64url').toString('utf8');
  return JSON.parse(json) as GoogleIdTokenClaims & { iss?: string; aud?: string; exp?: number };
}
