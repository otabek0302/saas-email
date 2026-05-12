/**
 * S1 IDENTITY — token hashing utilities.
 *
 * Refresh tokens, password-reset tokens, and email-verify tokens are
 * generated as opaque random bytes and stored in the DB as SHA-256
 * HEX digests. The plaintext is returned to the client exactly once.
 *
 * This file is the single source of truth for token shape. Keep
 * `TOKEN_BYTES` and the digest algorithm in sync with the column
 * size constraint in the DB schema (tokenHash varchar(64)).
 */

import { createHash, randomBytes } from 'node:crypto';

export const TOKEN_BYTES = 32; // 256 bits of entropy

export function generateOpaqueToken(): string {
  return randomBytes(TOKEN_BYTES).toString('base64url');
}

export function hashToken(token: string): string {
  if (typeof token !== 'string' || token.length === 0) {
    throw new Error('Token must be a non-empty string');
  }
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

/**
 * Generate a pair: plaintext to return to the client + hash for DB.
 */
export function generateTokenPair(): { plaintext: string; hash: string } {
  const plaintext = generateOpaqueToken();
  return { plaintext, hash: hashToken(plaintext) };
}
