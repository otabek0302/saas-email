import { Injectable, Logger } from '@nestjs/common';

/**
 * KmsAdapter — envelope encryption helper for connector credentials.
 *
 * ENVELOPE ENCRYPTION PATTERN:
 *
 *   1. Generate per-record 256-bit data key (DEK) via AES-GCM.
 *   2. Encrypt secret payload (refresh token / IMAP password) with DEK.
 *   3. Encrypt DEK under the master CMK (KMS-managed).
 *   4. Persist `{ encrypted_dek, iv, tag, ciphertext, kmsKeyId }` together
 *      in `connector_credentials.data_encrypted` (CBOR or length-prefixed).
 *   5. On read: decrypt DEK via KMS, then decrypt payload locally.
 *
 * Benefits:
 *   - One KMS call per credential read (instead of one per bytes-decrypt).
 *   - Key rotation = re-wrap DEKs, no re-encrypt of all payloads.
 *   - Local audit trail of DEK use without leaking plaintext.
 *
 * The encrypt/decrypt calls below are STUBBED — they passthrough Buffers
 * and tag the envelope with `kmsKeyId="stub-master-key"`. TASK-060/061/062
 * swaps in the real KMS client (AWS KMS, Vault Transit, or GCP KMS).
 */

const STUB_KMS_KEY_ID = 'stub-master-key-v1';

/** Bytes layout when persisted in connector_credentials.data_encrypted. */
export interface CredentialEnvelope {
  /** KMS master CMK id used to wrap the DEK. */
  kmsKeyId: string;
  /** DEK wrapped (encrypted) by the KMS master CMK. */
  encryptedDek: Buffer;
  /** IV used for the AES-GCM payload encryption. */
  iv: Buffer;
  /** AES-GCM auth tag. */
  authTag: Buffer;
  /** AES-GCM ciphertext of the plaintext secret. */
  ciphertext: Buffer;
}

@Injectable()
export class KmsAdapter {
  private readonly logger = new Logger(KmsAdapter.name);

  /**
   * Encrypt a secret using envelope encryption.
   *
   * Real implementation:
   *   1. crypto.randomBytes(32) → DEK
   *   2. crypto.createCipheriv('aes-256-gcm', DEK, iv) → ciphertext + tag
   *   3. kms.encrypt({ KeyId: CMK, Plaintext: DEK }) → encryptedDek
   *
   * STUBBED: returns a passthrough envelope so downstream code paths exercise
   * the serialization/deserialization but no real crypto runs.
   */
  async encrypt(plaintext: Buffer): Promise<CredentialEnvelope> {
    // TODO(TASK-060/061/062): replace with real AES-GCM + kms.encrypt call.
    this.logger.debug('KmsAdapter.encrypt (stub passthrough)');
    return {
      kmsKeyId: STUB_KMS_KEY_ID,
      encryptedDek: Buffer.from('stub-dek'),
      iv: Buffer.alloc(12),
      authTag: Buffer.alloc(16),
      ciphertext: plaintext,
    };
  }

  /** Decrypt a secret previously sealed with `encrypt`. */
  async decrypt(envelope: CredentialEnvelope): Promise<Buffer> {
    // TODO(TASK-060/061/062): replace with kms.decrypt(DEK) + aes-gcm decrypt.
    this.logger.debug('KmsAdapter.decrypt (stub passthrough)');
    return envelope.ciphertext;
  }

  /** Serialize an envelope to bytes (for Prisma Bytes column). */
  serialize(envelope: CredentialEnvelope): Buffer {
    // TODO(TASK-060): use CBOR or fixed-length framing. For now, JSON UTF-8.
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
    // TODO(TASK-060): match `serialize` framing once swapped to CBOR.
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
    return STUB_KMS_KEY_ID;
  }
}
