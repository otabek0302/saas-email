import { Injectable, Logger } from '@nestjs/common';
import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  createHash,
} from 'node:crypto';

/**
 * KmsAdapter — envelope encryption helper for connector credentials.
 *
 * **Implementation (this build):** real AES-256-GCM via `node:crypto`,
 * with the master KEK derived from the `KMS_KEK` env variable. Each
 * credential gets a fresh 256-bit DEK + 96-bit IV + 128-bit auth tag.
 *
 * Envelope layout (per record):
 *   - `kmsKeyId` — env-derived master key fingerprint (sha-256 of KEK
 *     bytes, first 16 hex chars). Lets us trace which KEK rotated when.
 *   - `encryptedDek` — DEK encrypted under the master KEK, also AES-GCM.
 *     Stored as `[iv (12B)][authTag (16B)][ciphertext (32B)]` concatenated.
 *   - `iv` — fresh IV for the payload AES-GCM.
 *   - `authTag` — payload AES-GCM auth tag.
 *   - `ciphertext` — AES-GCM-encrypted secret bytes.
 *
 * Upgrading to AWS KMS / Vault Transit later only changes how the DEK
 * gets wrapped — the rest of the call sites stay identical.
 */

const KEK_ENV_VAR = 'KMS_KEK';
const AES_KEY_BYTES = 32; // 256-bit
const GCM_IV_BYTES = 12; // 96-bit recommended for GCM
const GCM_TAG_BYTES = 16; // 128-bit

/** Bytes layout when persisted in `connector_credentials.data_encrypted`. */
export interface CredentialEnvelope {
  kmsKeyId: string;
  encryptedDek: Buffer;
  iv: Buffer;
  authTag: Buffer;
  ciphertext: Buffer;
}

@Injectable()
export class KmsAdapter {
  private readonly logger = new Logger(KmsAdapter.name);
  private readonly kek: Buffer;
  private readonly keyId: string;

  constructor() {
    const raw = process.env[KEK_ENV_VAR] ?? '';
    if (!raw || raw.length < 32) {
      // Fail loudly at startup — the previous behaviour silently passed
      // plaintext through. Better to refuse to boot than to lose secrets.
      throw new Error(
        `KmsAdapter: ${KEK_ENV_VAR} must be set to at least 32 characters in production`,
      );
    }
    // Derive a deterministic 256-bit KEK from the user-supplied secret.
    // Using sha-256(raw) lets us accept arbitrary-length input while
    // producing a key the right size for AES-256-GCM.
    this.kek = createHash('sha256').update(raw, 'utf8').digest();
    // Short fingerprint for key-rotation auditing. We never log the KEK.
    this.keyId = `kek-${createHash('sha256')
      .update(this.kek)
      .digest('hex')
      .slice(0, 16)}`;
  }

  /**
   * Encrypt a secret using envelope encryption.
   *
   *   1. randomBytes(32) → DEK
   *   2. aes-256-gcm(DEK, payload) → ciphertext + authTag
   *   3. aes-256-gcm(KEK, DEK) → wrapped DEK
   */
  async encrypt(plaintext: Buffer): Promise<CredentialEnvelope> {
    const dek = randomBytes(AES_KEY_BYTES);
    const iv = randomBytes(GCM_IV_BYTES);
    const cipher = createCipheriv('aes-256-gcm', dek, iv);
    const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    const authTag = cipher.getAuthTag();

    // Wrap the DEK under the master KEK.
    const dekIv = randomBytes(GCM_IV_BYTES);
    const dekCipher = createCipheriv('aes-256-gcm', this.kek, dekIv);
    const wrappedDek = Buffer.concat([
      dekCipher.update(dek),
      dekCipher.final(),
    ]);
    const dekTag = dekCipher.getAuthTag();

    // Pack [iv (12) | tag (16) | wrapped (32)] into a single Buffer.
    const encryptedDek = Buffer.concat([dekIv, dekTag, wrappedDek]);

    return {
      kmsKeyId: this.keyId,
      encryptedDek,
      iv,
      authTag,
      ciphertext,
    };
  }

  /** Decrypt a secret previously sealed with `encrypt`. */
  async decrypt(envelope: CredentialEnvelope): Promise<Buffer> {
    if (!envelope?.encryptedDek || envelope.encryptedDek.length < GCM_IV_BYTES + GCM_TAG_BYTES + AES_KEY_BYTES) {
      throw new Error('KmsAdapter: encryptedDek malformed');
    }
    // Unpack [dekIv | dekTag | wrappedDek].
    const dekIv = envelope.encryptedDek.subarray(0, GCM_IV_BYTES);
    const dekTag = envelope.encryptedDek.subarray(GCM_IV_BYTES, GCM_IV_BYTES + GCM_TAG_BYTES);
    const wrappedDek = envelope.encryptedDek.subarray(GCM_IV_BYTES + GCM_TAG_BYTES);

    const dekDecipher = createDecipheriv('aes-256-gcm', this.kek, dekIv);
    dekDecipher.setAuthTag(dekTag);
    const dek = Buffer.concat([dekDecipher.update(wrappedDek), dekDecipher.final()]);

    const decipher = createDecipheriv('aes-256-gcm', dek, envelope.iv);
    decipher.setAuthTag(envelope.authTag);
    return Buffer.concat([decipher.update(envelope.ciphertext), decipher.final()]);
  }

  /** Serialize an envelope to bytes (for Prisma Bytes column). */
  serialize(envelope: CredentialEnvelope): Buffer {
    const json = JSON.stringify({
      kmsKeyId: envelope.kmsKeyId,
      encryptedDek: envelope.encryptedDek.toString('base64'),
      iv: envelope.iv.toString('base64'),
      authTag: envelope.authTag.toString('base64'),
      ciphertext: envelope.ciphertext.toString('base64'),
    });
    return Buffer.from(json, 'utf8');
  }

  /** Deserialize bytes from Prisma back into an envelope. */
  deserialize(bytes: Buffer): CredentialEnvelope {
    const parsed = JSON.parse(bytes.toString('utf8')) as {
      kmsKeyId: string;
      encryptedDek: string;
      iv: string;
      authTag: string;
      ciphertext: string;
    };
    return {
      kmsKeyId: parsed.kmsKeyId,
      encryptedDek: Buffer.from(parsed.encryptedDek, 'base64'),
      iv: Buffer.from(parsed.iv, 'base64'),
      authTag: Buffer.from(parsed.authTag, 'base64'),
      ciphertext: Buffer.from(parsed.ciphertext, 'base64'),
    };
  }

  /** Current master key id (for persistence + rotation tracking). */
  currentKeyId(): string {
    return this.keyId;
  }
}
