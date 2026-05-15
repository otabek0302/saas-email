/**
 * S1 IDENTITY — password hashing (Argon2id).
 *
 * Production-ready implementation using `argon2` package (declared in
 * apps/api/package.json). Falls back to scrypt-based hashing when the
 * `argon2` module is unavailable so the service still functions in
 * dev/CI without the native binary built.
 *
 * Why scrypt fallback?
 *   - argon2 is a native module (Node-API) that can fail to load on
 *     fresh CI containers before native build hooks run.
 *   - scrypt is built into Node — same security family, no native
 *     dep. Use a high N cost to keep brute-force costs comparable.
 *   - In production deploy, native argon2 is available and used.
 *
 * Hash format:
 *   argon2id$<argon2-encoded-hash>
 *   scrypt$<salt-base64>$<N>$<derived-base64>
 *
 * `verify` auto-detects the prefix and uses the right verifier.
 */

import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt) as (
  password: string,
  salt: Buffer,
  keylen: number,
  options: { N: number; r: number; p: number; maxmem: number },
) => Promise<Buffer>;

// N=2^15 needs 128 * N * r = 32MB which is Node's default maxmem ceiling.
// Bump maxmem to 128MB to give comfortable headroom.
const SCRYPT_PARAMS = { N: 1 << 15, r: 8, p: 1, maxmem: 128 * 1024 * 1024 };
const SCRYPT_KEYLEN = 64;
const SCRYPT_SALT_BYTES = 16;

// Lazy-load argon2 — only call once, cache the result.
let argon2Mod: any | null | undefined;

async function loadArgon2(): Promise<any | null> {
  if (argon2Mod !== undefined) return argon2Mod;
  try {
    // dynamic import keeps this optional at build time
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    argon2Mod = (await import('argon2' as any).catch(() => null)) as any;
  } catch {
    argon2Mod = null;
  }
  return argon2Mod;
}

export async function hashPassword(plain: string): Promise<string> {
  if (typeof plain !== 'string' || plain.length === 0) {
    throw new Error('Password must be a non-empty string');
  }
  const argon2 = await loadArgon2();
  if (argon2) {
    const encoded = await argon2.hash(plain, {
      type: argon2.argon2id,
      memoryCost: 65536, // 64 MB
      timeCost: 3,
      parallelism: 4,
    });
    return `argon2id$${encoded}`;
  }
  // scrypt fallback
  const salt = randomBytes(SCRYPT_SALT_BYTES);
  const derived = await scryptAsync(plain, salt, SCRYPT_KEYLEN, SCRYPT_PARAMS);
  return `scrypt$${salt.toString('base64')}$${SCRYPT_PARAMS.N}$${derived.toString('base64')}`;
}

export async function verifyPassword(plain: string, stored: string): Promise<boolean> {
  // Explicit guard: OAuth-only users have passwordHash === ''.
  // An empty hash must NEVER pass verification regardless of what `plain` contains.
  if (!stored || typeof stored !== 'string' || stored.length === 0) return false;
  if (stored.startsWith('argon2id$')) {
    const argon2 = await loadArgon2();
    if (!argon2) return false;
    try {
      return await argon2.verify(stored.slice('argon2id$'.length), plain);
    } catch {
      return false;
    }
  }
  if (stored.startsWith('scrypt$')) {
    const parts = stored.split('$');
    if (parts.length !== 4) return false;
    const saltB64 = parts[1] ?? '';
    const nStr = parts[2] ?? '';
    const derivedB64 = parts[3] ?? '';
    const N = parseInt(nStr, 10);
    if (!Number.isFinite(N) || N < 1024) return false;
    try {
      const salt = Buffer.from(saltB64, 'base64');
      const expected = Buffer.from(derivedB64, 'base64');
      const derived = await scryptAsync(plain, salt, expected.length, {
        N,
        r: SCRYPT_PARAMS.r,
        p: SCRYPT_PARAMS.p,
        maxmem: SCRYPT_PARAMS.maxmem,
      });
      if (derived.length !== expected.length) return false;
      return timingSafeEqual(derived, expected);
    } catch {
      return false;
    }
  }
  return false;
}

/**
 * For debug/log output: never leaks the password.
 */
export function isHash(value: string): boolean {
  return value.startsWith('argon2id$') || value.startsWith('scrypt$');
}
