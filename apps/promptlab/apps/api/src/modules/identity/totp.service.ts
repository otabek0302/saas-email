import {
  Injectable,
  Logger,
  BadRequestException,
  ConflictException,
  UnauthorizedException,
  NotFoundException,
} from '@nestjs/common';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { IdentityRepository } from './repository.js';
import { IdentityService } from './service.js';
import { KmsAdapter } from './kms.adapter.js';
import { hashToken } from './token-hash.util.js';

const TOTP_PERIOD = 30; // seconds
const TOTP_DIGITS = 6;
const TOTP_WINDOW = 1; // +/-1 step tolerance for clock skew
const BACKUP_CODE_COUNT = 10;

/**
 * S1 IDENTITY — TOTP 2FA (TASK-012).
 *
 * RFC 6238 (TOTP) on top of RFC 4226 (HOTP) using node:crypto. No
 * external dependency; full implementation.
 *
 * Secrets + backup codes are encrypted via KmsAdapter envelope before
 * persistence. Backup codes are stored as SHA-256 hashes of the
 * plaintext + KMS-encrypted ciphertext list for at-rest defense.
 */
@Injectable()
export class TotpService {
  private readonly logger = new Logger(TotpService.name);

  constructor(
    private readonly repo: IdentityRepository,
    private readonly identity: IdentityService,
    private readonly kms: KmsAdapter,
  ) {}

  /**
   * Begin enrollment. Returns a provisioning URI + plaintext backup
   * codes. Caller must persist `verifyAt` once user enters the first
   * valid TOTP code.
   */
  async enroll(userId: string, accountLabel: string): Promise<{
    otpauthUri: string;
    secret: string;
    backupCodes: string[];
  }> {
    const user = await this.repo.findUserById(userId);
    if (!user) {
      throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User not found' });
    }
    const existing = await this.repo.findTwoFactorByUserId(userId);
    if (existing?.enabledAt) {
      throw new ConflictException({ code: 'TOTP_ALREADY_ENABLED', message: '2FA already enabled' });
    }

    const secret = generateBase32Secret(20);
    const backupCodes = generateBackupCodes(BACKUP_CODE_COUNT);

    const secretCipher = await this.kms.encrypt(Buffer.from(secret, 'utf8'));
    const backupHashes = backupCodes.map((c) => hashToken(c));
    const backupCipher = await this.kms.encrypt(Buffer.from(JSON.stringify(backupHashes), 'utf8'));

    await this.repo.upsertTwoFactor(userId, {
      secretCiphertext: secretCipher.ciphertext,
      secretDek: secretCipher.dek,
      backupCodesCiphertext: backupCipher.ciphertext,
      backupCodesDek: backupCipher.dek,
      enabledAt: null,
    });

    const label = encodeURIComponent(`${accountLabel}:${user.email}`);
    const issuer = encodeURIComponent('PromptLab');
    const otpauthUri =
      `otpauth://totp/${label}?secret=${secret}&issuer=${issuer}` +
      `&algorithm=SHA1&digits=${TOTP_DIGITS}&period=${TOTP_PERIOD}`;
    return { otpauthUri, secret, backupCodes };
  }

  /**
   * Verify the code from the authenticator app and (if first verify)
   * mark 2FA enabled. Also used during signin challenge.
   */
  async verify(userId: string, code: string): Promise<{
    tokens: { accessToken: string; refreshToken: string };
  }> {
    const user = await this.repo.findUserById(userId);
    if (!user) {
      throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User not found' });
    }
    const settings = await this.repo.findTwoFactorByUserId(userId);
    if (!settings) {
      throw new BadRequestException({ code: 'TOTP_NOT_ENROLLED', message: '2FA not enrolled' });
    }
    const secretBuf = await this.kms.decrypt({
      ciphertext: settings.secretCiphertext,
      dek: settings.secretDek,
    });
    const secret = secretBuf.toString('utf8');
    const valid = verifyTotp(secret, code);
    if (!valid) {
      // Maybe it's a backup code? Backup codes are alphanumeric ≥ 10
      // chars, distinct from 6-digit numeric.
      if (await this.consumeBackupCode(userId, code, settings)) {
        return this.markEnabledAndIssue(user, settings.enabledAt);
      }
      throw new UnauthorizedException({ code: 'TOTP_INVALID', message: 'Invalid 2FA code' });
    }
    return this.markEnabledAndIssue(user, settings.enabledAt);
  }

  async regenerateBackupCodes(userId: string): Promise<{ backupCodes: string[] }> {
    const settings = await this.repo.findTwoFactorByUserId(userId);
    if (!settings?.enabledAt) {
      throw new BadRequestException({ code: 'TOTP_NOT_ENABLED', message: '2FA must be enabled first' });
    }
    const backupCodes = generateBackupCodes(BACKUP_CODE_COUNT);
    const backupHashes = backupCodes.map((c) => hashToken(c));
    const backupCipher = await this.kms.encrypt(Buffer.from(JSON.stringify(backupHashes), 'utf8'));
    await this.repo.upsertTwoFactor(userId, {
      secretCiphertext: settings.secretCiphertext,
      secretDek: settings.secretDek,
      backupCodesCiphertext: backupCipher.ciphertext,
      backupCodesDek: backupCipher.dek,
      enabledAt: settings.enabledAt,
    });
    return { backupCodes };
  }

  async disable(userId: string, code: string): Promise<void> {
    await this.verify(userId, code);
    await this.repo.deleteTwoFactor(userId);
  }

  // ─── helpers ───────────────────────────────────────────────────
  private async markEnabledAndIssue(
    user: { id: string; email: string; role: 'USER' | 'ADMIN' | 'SUPER_ADMIN' },
    alreadyEnabledAt: Date | null,
  ): Promise<{ tokens: { accessToken: string; refreshToken: string } }> {
    if (!alreadyEnabledAt) {
      const settings = await this.repo.findTwoFactorByUserId(user.id);
      if (settings) {
        await this.repo.upsertTwoFactor(user.id, {
          secretCiphertext: settings.secretCiphertext,
          secretDek: settings.secretDek,
          backupCodesCiphertext: settings.backupCodesCiphertext,
          backupCodesDek: settings.backupCodesDek,
          enabledAt: new Date(),
        });
      }
      await this.repo.updateUser(user.id, { twoFactorEnabled: true });
    }
    const tokens = await this.identity.issueTokens(user);
    return { tokens };
  }

  /**
   * Backup code consumption: decrypt the stored hash list, compare,
   * mark the matched hash as consumed by removing it from the list,
   * then re-encrypt + persist.
   */
  private async consumeBackupCode(
    userId: string,
    code: string,
    settings: {
      backupCodesCiphertext: Buffer;
      backupCodesDek: Buffer;
      secretCiphertext: Buffer;
      secretDek: Buffer;
      enabledAt: Date | null;
    },
  ): Promise<boolean> {
    const candidate = hashToken(code.trim());
    const buf = await this.kms.decrypt({
      ciphertext: settings.backupCodesCiphertext,
      dek: settings.backupCodesDek,
    });
    const hashes = JSON.parse(buf.toString('utf8')) as string[];
    const idx = hashes.findIndex((h) => timingSafeStringEqual(h, candidate));
    if (idx === -1) return false;
    const remaining = [...hashes.slice(0, idx), ...hashes.slice(idx + 1)];
    const recipher = await this.kms.encrypt(Buffer.from(JSON.stringify(remaining), 'utf8'));
    await this.repo.upsertTwoFactor(userId, {
      secretCiphertext: settings.secretCiphertext,
      secretDek: settings.secretDek,
      backupCodesCiphertext: recipher.ciphertext,
      backupCodesDek: recipher.dek,
      enabledAt: settings.enabledAt,
    });
    return true;
  }
}

// ─── pure TOTP math (RFC 4226 / 6238) ───────────────────────────
function verifyTotp(secret: string, code: string): boolean {
  const trimmed = code.replace(/\s+/g, '');
  if (!/^[0-9]{6}$/.test(trimmed)) return false;
  const t = Math.floor(Date.now() / 1000 / TOTP_PERIOD);
  for (let off = -TOTP_WINDOW; off <= TOTP_WINDOW; off++) {
    if (hotp(secret, t + off) === trimmed) return true;
  }
  return false;
}

function hotp(base32Secret: string, counter: number): string {
  const key = base32Decode(base32Secret);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(BigInt(counter), 0);
  const mac = createHmac('sha1', key).update(counterBuf).digest();
  const offset = (mac[mac.length - 1] ?? 0) & 0x0f;
  const code =
    (((mac[offset] ?? 0) & 0x7f) << 24) |
    (((mac[offset + 1] ?? 0) & 0xff) << 16) |
    (((mac[offset + 2] ?? 0) & 0xff) << 8) |
    ((mac[offset + 3] ?? 0) & 0xff);
  return String(code % 10 ** TOTP_DIGITS).padStart(TOTP_DIGITS, '0');
}

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function generateBase32Secret(bytes: number): string {
  const raw = randomBytes(bytes);
  let bits = '';
  for (const b of raw) bits += b.toString(2).padStart(8, '0');
  let out = '';
  for (let i = 0; i + 5 <= bits.length; i += 5) {
    out += BASE32[parseInt(bits.slice(i, i + 5), 2)];
  }
  return out;
}

function base32Decode(input: string): Buffer {
  const clean = input.replace(/=+$/, '').toUpperCase();
  let bits = '';
  for (const c of clean) {
    const idx = BASE32.indexOf(c);
    if (idx === -1) throw new Error('invalid base32');
    bits += idx.toString(2).padStart(5, '0');
  }
  const out: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) {
    out.push(parseInt(bits.slice(i, i + 8), 2));
  }
  return Buffer.from(out);
}

function generateBackupCodes(count: number): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    const raw = randomBytes(6).toString('base64url').replace(/[^A-Za-z0-9]/g, '').slice(0, 10).toUpperCase();
    // Pad to 10 chars deterministically if base64url stripping shortened it.
    codes.push(raw.padEnd(10, 'X'));
  }
  return codes;
}

function timingSafeStringEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}
