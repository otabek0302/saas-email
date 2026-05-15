/**
 * S1 IDENTITY — JWT issuance + verification.
 *
 * Access tokens: RS256 (asymmetric). Short-lived (15 min) so that
 * compromise has bounded blast radius. Other services verify with
 * the public key only — no shared secret.
 *
 * Refresh tokens are NOT JWTs — they are opaque random bytes
 * (see token-hash.util.ts) stored hashed in `sessions` for rotation
 * and revocation. Treating refresh tokens as JWTs would prevent
 * server-side revocation; opaque + hashed is the correct shape.
 *
 * Falls back to HS256 + an env-derived secret when no RS256 keypair
 * is configured (dev/CI). Production deploy must set
 * `JWT_PRIVATE_KEY` + `JWT_PUBLIC_KEY` so RS256 is used.
 */

import {
  createHmac,
  createSign,
  createVerify,
  timingSafeEqual,
  randomUUID,
  type KeyObject,
} from 'node:crypto';

/**
 * Plan status surfaced into the JWT so middleware can enforce the
 * trial-expiry lockdown without hitting the API on every navigation.
 *
 *   trialing → trial active, full feature surface
 *   active   → paid subscription in good standing
 *   expired  → trial ended, lockdown gate redirects to /trial-expired
 *   free     → on the perpetual Free tier (or unknown/defensive default)
 */
export type PlanStatus = 'trialing' | 'active' | 'expired' | 'free';

export interface AccessTokenClaims {
  sub: string;
  email: string;
  role: 'USER' | 'ADMIN' | 'SUPER_ADMIN';
  email_verified: boolean;
  /**
   * Workspace-derived subscription status. Middleware reads this to gate
   * the dashboard surface on trial expiry. Defaults to 'free' when the
   * workspace/subscription lookup fails so we fail safe.
   */
  plan_status: PlanStatus;
  iat: number;
  exp: number;
  jti: string;
}

export interface JwtConfig {
  /** Algorithm preference; auto-downgrades to HS256 if no RS keys */
  algorithm: 'RS256' | 'HS256';
  /** PEM private key for RS256 signing */
  privateKey?: string | KeyObject;
  /** PEM public key for RS256 verification */
  publicKey?: string | KeyObject;
  /** Shared secret for HS256 fallback */
  secret?: string;
  /** Access-token TTL in seconds (default: 900 = 15min) */
  accessTtlSeconds?: number;
}

const DEFAULT_TTL = 900;

function b64url(buf: Buffer | string): string {
  return Buffer.from(buf).toString('base64url');
}

function b64urlDecode(input: string): Buffer {
  return Buffer.from(input, 'base64url');
}

function selectAlgorithm(cfg: JwtConfig): { alg: 'RS256' | 'HS256'; canSign: boolean; canVerify: boolean } {
  const hasRs = !!(cfg.privateKey && cfg.publicKey);
  const hasHs = !!cfg.secret;
  if (cfg.algorithm === 'RS256' && hasRs) return { alg: 'RS256', canSign: true, canVerify: true };
  if (hasHs) return { alg: 'HS256', canSign: true, canVerify: true };
  return { alg: 'HS256', canSign: false, canVerify: false };
}

export function signAccessToken(
  payload: Omit<AccessTokenClaims, 'iat' | 'exp' | 'jti'>,
  cfg: JwtConfig,
): string {
  // email_verified must be explicitly provided — default-false prevents accidental gate bypass.
  if (typeof payload.email_verified !== 'boolean') {
    throw new Error('signAccessToken: email_verified claim is required and must be a boolean');
  }
  // plan_status: must be one of the four PlanStatus literals. Reject unknown
  // values rather than silently defaulting — a missing claim is a wiring bug
  // we want to surface in dev, not a degraded-mode prod outage.
  const validPlanStatus: ReadonlySet<PlanStatus> = new Set([
    'trialing',
    'active',
    'expired',
    'free',
  ]);
  if (!validPlanStatus.has(payload.plan_status)) {
    throw new Error(
      `signAccessToken: plan_status claim must be one of trialing|active|expired|free (got ${String(payload.plan_status)})`,
    );
  }
  const sel = selectAlgorithm(cfg);
  if (!sel.canSign) {
    throw new Error('JWT signing not configured (need JWT_PRIVATE_KEY or JWT_SECRET)');
  }
  const now = Math.floor(Date.now() / 1000);
  const claims: AccessTokenClaims = {
    ...payload,
    iat: now,
    exp: now + (cfg.accessTtlSeconds ?? DEFAULT_TTL),
    jti: randomUUID(),
  };
  const header = { alg: sel.alg, typ: 'JWT' };
  const encHeader = b64url(JSON.stringify(header));
  const encPayload = b64url(JSON.stringify(claims));
  const signingInput = `${encHeader}.${encPayload}`;
  let signature: Buffer;
  if (sel.alg === 'RS256') {
    const signer = createSign('RSA-SHA256');
    signer.update(signingInput);
    signature = signer.sign(cfg.privateKey as string);
  } else {
    const hmac = createHmac('sha256', cfg.secret as string);
    hmac.update(signingInput);
    signature = hmac.digest();
  }
  return `${signingInput}.${b64url(signature)}`;
}

export function verifyAccessToken(token: string, cfg: JwtConfig): AccessTokenClaims {
  if (typeof token !== 'string' || token.split('.').length !== 3) {
    throw new Error('Malformed token');
  }
  const sel = selectAlgorithm(cfg);
  if (!sel.canVerify) {
    throw new Error('JWT verification not configured');
  }
  const [encHeader, encPayload, encSig] = token.split('.') as [string, string, string];
  const signingInput = `${encHeader}.${encPayload}`;
  const signature = b64urlDecode(encSig);
  let valid = false;
  if (sel.alg === 'RS256') {
    const verifier = createVerify('RSA-SHA256');
    verifier.update(signingInput);
    valid = verifier.verify(cfg.publicKey as string, signature);
  } else {
    const hmac = createHmac('sha256', cfg.secret as string);
    hmac.update(signingInput);
    const expected = hmac.digest();
    valid = signature.length === expected.length && timingSafeEqual(signature, expected);
  }
  if (!valid) throw new Error('Invalid token signature');
  const claims = JSON.parse(b64urlDecode(encPayload).toString('utf8')) as AccessTokenClaims;
  const now = Math.floor(Date.now() / 1000);
  if (claims.exp <= now) throw new Error('Token expired');
  return claims;
}

/**
 * 2FA challenge token — short-lived (5min) signed JWT that proves the user
 * passed the password step. The /auth/2fa/challenge endpoint accepts this
 * token + the TOTP code and issues real session tokens.
 *
 * Separating "passed password" from "passed TOTP" prevents leaking userId
 * to the client during the brief 2FA window. The challenge token is
 * single-purpose: only `/auth/2fa/challenge` accepts it.
 */
export interface ChallengeTokenClaims {
  sub: string; // userId
  purpose: 'totp_challenge';
  iat: number;
  exp: number;
}

const CHALLENGE_TTL_SECONDS = 5 * 60;

export function signChallengeToken(userId: string, cfg: JwtConfig): string {
  const sel = selectAlgorithm(cfg);
  if (!sel.canSign) {
    throw new Error('JWT signing not configured (need JWT_PRIVATE_KEY or JWT_SECRET)');
  }
  const now = Math.floor(Date.now() / 1000);
  const claims: ChallengeTokenClaims = {
    sub: userId,
    purpose: 'totp_challenge',
    iat: now,
    exp: now + CHALLENGE_TTL_SECONDS,
  };
  const header = { alg: sel.alg, typ: 'JWT' };
  const encHeader = b64url(JSON.stringify(header));
  const encPayload = b64url(JSON.stringify(claims));
  const signingInput = `${encHeader}.${encPayload}`;
  let signature: Buffer;
  if (sel.alg === 'RS256') {
    const signer = createSign('RSA-SHA256');
    signer.update(signingInput);
    signature = signer.sign(cfg.privateKey as string);
  } else {
    const hmac = createHmac('sha256', cfg.secret as string);
    hmac.update(signingInput);
    signature = hmac.digest();
  }
  return `${signingInput}.${b64url(signature)}`;
}

export function verifyChallengeToken(token: string, cfg: JwtConfig): ChallengeTokenClaims {
  if (typeof token !== 'string' || token.split('.').length !== 3) {
    throw new Error('Malformed challenge token');
  }
  const sel = selectAlgorithm(cfg);
  if (!sel.canVerify) {
    throw new Error('JWT verification not configured');
  }
  const [encHeader, encPayload, encSig] = token.split('.') as [string, string, string];
  const signingInput = `${encHeader}.${encPayload}`;
  const signature = b64urlDecode(encSig);
  let valid = false;
  if (sel.alg === 'RS256') {
    const verifier = createVerify('RSA-SHA256');
    verifier.update(signingInput);
    valid = verifier.verify(cfg.publicKey as string, signature);
  } else {
    const hmac = createHmac('sha256', cfg.secret as string);
    hmac.update(signingInput);
    const expected = hmac.digest();
    valid = signature.length === expected.length && timingSafeEqual(signature, expected);
  }
  if (!valid) throw new Error('Invalid challenge token signature');
  const claims = JSON.parse(b64urlDecode(encPayload).toString('utf8')) as ChallengeTokenClaims;
  if (claims.purpose !== 'totp_challenge') throw new Error('Wrong token purpose');
  const now = Math.floor(Date.now() / 1000);
  if (claims.exp <= now) throw new Error('Challenge token expired');
  return claims;
}

/**
 * Read config from env at startup.
 */
export function jwtConfigFromEnv(): JwtConfig {
  const privateKey = process.env['JWT_PRIVATE_KEY'];
  const publicKey = process.env['JWT_PUBLIC_KEY'];
  const secret = process.env['JWT_SECRET'];
  const ttl = process.env['JWT_ACCESS_TTL_SECONDS'];
  return {
    algorithm: privateKey && publicKey ? 'RS256' : 'HS256',
    ...(privateKey ? { privateKey } : {}),
    ...(publicKey ? { publicKey } : {}),
    ...(secret ? { secret } : {}),
    ...(ttl ? { accessTtlSeconds: parseInt(ttl, 10) } : {}),
  };
}
